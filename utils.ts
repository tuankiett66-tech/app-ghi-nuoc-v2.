
import { Customer, GroupMember, DailySupplyReading, LossRecord, SystemConfig, WaterGroup, BankStatementTx, BankStatementParseResult, BankReconcileCandidate, BankReconcileItem } from './types';

// Helper to load XLSX dynamically
const getXLSX = async () => {
  // @ts-ignore
  const mod = await import('xlsx-js-style');
  return mod.default || mod;
};

export const parseStringOrDateToNumber = (val: any): number => {
  if (val === undefined || val === null || val === '') return 0;
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  const str = String(val).trim();
  if (!str) return 0;

  // 1. If it's a simple integer/decimal, parse directly
  if (/^\d+$/.test(str)) {
    return parseInt(str, 10);
  }
  if (/^\d+\.\d+$/.test(str)) {
    return parseFloat(str);
  }

  // 2. Parse date-like patterns
  let dateObj: Date | null = null;
  
  // ISO date strings or date string with timezone/UTC stamp
  if (str.includes('T') && (str.includes('Z') || str.includes('+') || /[-+]\d{2}:\d{2}$/.test(str))) {
    const parsed = new Date(str);
    if (parsed && !isNaN(parsed.getTime())) {
      dateObj = parsed;
    }
  }

  // Standard Vietnamese DD/MM/YYYY format
  const dmyMatch = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const month = parseInt(dmyMatch[2], 10) - 1;
    const year = parseInt(dmyMatch[3], 10);
    // Use local Date constructor
    dateObj = new Date(year, month, day);
  }

  // Month/Year format (e.g. "11/2079", "3/3136")
  const myMatch = str.match(/^(\d{1,2})\/(\d{4})$/);
  if (myMatch) {
    const month = parseInt(myMatch[1], 10) - 1;
    const year = parseInt(myMatch[2], 10);
    // Usually Google Sheets treats MM/YYYY cell formats as 1st of that month
    dateObj = new Date(year, month, 1);
  }

  if (dateObj && !isNaN(dateObj.getTime())) {
    // Base Excel date (Dec 30, 1899)
    const baseDate = new Date(1899, 11, 30);
    const diffMs = dateObj.getTime() - baseDate.getTime();
    const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
    if (diffDays > 0) {
      return diffDays;
    }
  }

  const num = parseFloat(str);
  return isNaN(num) ? 0 : num;
};

// Ham xu ly so tu Excel mot cach an toan (Xoa moi dau phay, dau cham phan cach hang ngan)
export const parseSafe = (val: any): number => {
  if (val === undefined || val === null || val === '') return 0;
  if (typeof val === 'number') return isNaN(val) ? 0 : val;
  const str = String(val).trim();
  if (!str) return 0;

  // Intercept Excel Date Auto-Formatting bug (like "11/2079", "3/3136" or ISO timestamps)
  if (str.includes('/') && /^\d{1,2}\/\d{2,4}/.test(str)) {
    const recovered = parseStringOrDateToNumber(str);
    if (recovered > 0) return recovered;
  }
  if (str.includes('T') && (str.includes('Z') || str.includes('+'))) {
    const recovered = parseStringOrDateToNumber(str);
    if (recovered > 0) return recovered;
  }

  // Loai bo tat ca ky tu khong phai so hoac dau cham/phay de xu ly chuoi
  const clean = str.replace(/[.,\s]/g, '').replace(/[^0-9-]/g, '');
  return parseInt(clean) || 0;
};

export const calculateRow = (cust: any, rate: number) => {
  const ni = parseSafe(cust.newIndex);
  const oi = parseSafe(cust.oldIndex);
  const od = parseSafe(cust.oldDebt);
  const paid = parseSafe(cust.paid);
  const maKH = String(cust.maKH || "");
  const name = String(cust.name || "").toUpperCase().trim();
  const phone = String(cust.phone || "");
  const phoneTenant = String(cust.phoneTenant || "");
  
  // Ensure rate is a valid number
  const validRate = (typeof rate === 'number' && !isNaN(rate)) ? rate : 18000;
  
  const vol = (ni > 0 && ni >= oi) ? (ni - oi) : 0;
  const amt = vol * validRate;
  const bal = (amt + od) - paid;
  
  return {
    ...cust,
    maKH,
    name,
    phone,
    phoneTenant,
    newIndex: ni, oldIndex: oi, oldDebt: od, paid: paid,
    volume: vol, amount: amt, balance: bal,
    status: (bal <= 0 && (ni > 0 || od > 0)) ? 'paid' : 'unpaid'
  };
};

export const normalizeDate = (dateStr: any): string => {
  if (!dateStr) {
    const now = new Date();
    return now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0');
  }
  const str = String(dateStr).trim();
  
  // Nếu là chuỗi chính xác YYYY-MM-DD (độ dài 10), trả về luôn
  // Tránh parse Date vì có thể bị lệch múi giờ nếu máy khách có cấu hình lạ
  if (/^\d{4}-\d{2}-\d{2}$/.test(str) && str.length === 10) return str;
  
  // Đối sánh thủ công định dạng ngày tháng của VN (DD/MM/YYYY hoặc DD/MM/YY) để tránh parse sai trên các môi trường máy khách khác nhau
  const dmYMatch = str.match(/^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/);
  if (dmYMatch) {
    const day = dmYMatch[1].padStart(2, '0');
    const month = dmYMatch[2].padStart(2, '0');
    let year = dmYMatch[3];
    if (year.length === 2) {
      year = "20" + year;
    }
    return `${year}-${month}-${day}`;
  }

  // Đối sánh định dạng chỉ có ngày/tháng (DD/MM), tự động gán năm hiện tại (ví dụ: "01/05" -> "2026-05-01")
  const dmMatch = str.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (dmMatch) {
    const day = dmMatch[1].padStart(2, '0');
    const month = dmMatch[2].padStart(2, '0');
    const year = new Date().getFullYear();
    return `${year}-${month}-${day}`;
  }

  // Nếu là chuỗi ISO (có chữ T) hoặc các định dạng khác
  // Phải parse bằng new Date() và lấy ngày theo giờ ĐỊA PHƯƠNG (Local Time)
  // để bù đắp các chuỗi UTC từ Google Sheets/Excel (ví dụ: 2026-04-29T17:00:00Z là sáng ngày 30/04)
  const d = new Date(str);
  if (!isNaN(d.getTime())) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }
  return str;
};

export const isDateStale = (dateStr: string | undefined | null): boolean => {
  if (!dateStr) return false;
  try {
    const normalized = normalizeDate(dateStr);
    const parts = normalized.split('-');
    if (parts.length === 3) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const dateObj = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]));
      dateObj.setHours(0, 0, 0, 0);
      
      const diffTime = Math.abs(today.getTime() - dateObj.getTime());
      const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
      
      const isDifferentMonth = today.getFullYear() !== dateObj.getFullYear() || today.getMonth() !== dateObj.getMonth();
      
      return diffDays > 7 || isDifferentMonth;
    }
  } catch (e) {
    console.error("Lỗi khi kiểm tra ngày hết hạn:", e);
  }
  return true;
};

export const normalizeTime = (timeStr: any): string => {
  if (!timeStr) return '--:--';
  const str = String(timeStr);
  
  // Nếu là chuỗi ISO hoặc có T
  if (str.includes('T')) {
    const d = new Date(str);
    if (!isNaN(d.getTime())) {
      const h = String(d.getHours()).padStart(2, '0');
      const m = String(d.getMinutes()).padStart(2, '0');
      return `${h}:${m}`;
    }
  }
  
  // Nếu đã có dạng HH:mm
  const timeMatch = str.match(/(\d{1,2}):(\d{2})/);
  if (timeMatch) {
    return `${timeMatch[1].padStart(2, '0')}:${timeMatch[2]}`;
  }
  
  return str;
};

export const formatDateDisplay = (dateStr: any): string => {
  const norm = normalizeDate(dateStr);
  const parts = norm.split('-');
  if (parts.length >= 3) {
    return `${parts[2]}/${parts[1]}`;
  }
  return norm;
};

export const formatCurrency = (value: number) => {
  if (value === undefined || value === null) return "0 đ";
  return Math.round(value).toLocaleString('vi-VN') + ' đ';
};

export const copyToClipboard = async (text: string) => {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    } else {
      const textArea = document.createElement("textarea");
      textArea.value = text;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
      return true;
    }
  } catch (err) {
    return false;
  }
};

export const normalizeString = (val: any): string => {
  const str = String(val || "");
  return str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/[^a-z0-9 ]/g, "").trim();
};

export const normalizePhoneForZalo = (phone: any): string => {
  let p = String(phone || "").replace(/[^0-9]/g, '');
  if (p.startsWith('0')) {
    p = '84' + p.substring(1);
  }
  return p;
};

// Chuan hoa SDT ve dang 0xxx Viet Nam cho link zalo.me
export const normalizePhoneForZaloLocal = (phone: any): string => {
  let p = String(phone || "").replace(/[^0-9]/g, '');
  if (!p) return '';
  if (p.startsWith('84') && p.length >= 11) {
    p = '0' + p.substring(2);
  }
  return p;
};

// Mo thang App Zalo (Android dung Intent com.zing.zalo, iOS/PC mo tab ngoai PWA de kich hoat app / giu tab App)
export const openZaloChat = (phone: any): boolean => {
  const localPhone = normalizePhoneForZaloLocal(phone);
  if (!localPhone || localPhone.length < 9) {
    return false;
  }

  const webUrl = `https://zalo.me/${localPhone}`;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isAndroid = /Android/i.test(ua);

  if (isAndroid) {
    window.location.href = `intent://zalo.me/${localPhone}#Intent;scheme=https;package=com.zing.zalo;S.browser_fallback_url=${encodeURIComponent(webUrl)};end`;
    return true;
  }

  const link = document.createElement('a');
  link.href = webUrl;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return true;
};

export const parseSafeBool = (val: any): boolean => {
  if (val === undefined || val === null) return false;
  if (typeof val === 'boolean') return val;
  const s = String(val).trim().toUpperCase();
  return s === 'TRUE' || s === 'YES' || s === 'X' || s === '1' || s === 'T';
};

export const safeJsonStringify = (obj: any, indent?: number): string => {
  const seen = new WeakSet();
  return JSON.stringify(obj, (key, value) => {
    try {
      if (typeof value === 'object' && value !== null) {
        if (seen.has(value)) {
          return "[Circular]";
        }
        seen.add(value);
        
        // If it is a DOM node or has React internal Fiber structure, prevent circular/deep serialization
        if (typeof Node !== 'undefined' && value instanceof Node) {
          return `[Node: ${value.nodeName || 'DOM Node'}]`;
        }

        if (typeof Window !== 'undefined' && value instanceof Window) {
          return "[Window]";
        }

        if (typeof Document !== 'undefined' && value instanceof Document) {
          return "[Document]";
        }
        
        const constructorName = value.constructor?.name || '';
        if (
          constructorName.includes('Element') || 
          constructorName.includes('Fiber') || 
          constructorName.includes('Event') ||
          constructorName.includes('SyntheticEvent')
        ) {
          return `[Non-serializable: ${constructorName || 'DOM/React Element'}]`;
        }
      }
      if (typeof value === 'function') {
        return "[Function]";
      }
      return value;
    } catch (e) {
      return "[Unserializable]";
    }
  }, indent);
};

export const ensureUniqueIds = (list: Customer[]): Customer[] => {
  if (!Array.isArray(list)) return [];
  const seenIds = new Set<string>();
  return list.map(c => {
    let uniqueId = c.id;
    let suffix = 1;
    while (seenIds.has(uniqueId)) {
      uniqueId = `${c.id}-dup${suffix}`;
      suffix++;
    }
    seenIds.add(uniqueId);
    return { ...c, id: uniqueId };
  });
};

export const getBillingMonthYear = () => {
  const d = new Date();
  const actualMonth = d.getMonth() + 1;
  const actualYear = d.getFullYear();
  let ky = actualMonth - 1;
  let kyYear = actualYear;
  if (ky === 0) {
    ky = 12;
    kyYear = actualYear - 1;
  }
  const m = ky.toString().padStart(2, '0');
  return `${m}/${kyYear}`;
};

export const getZaloBillingHeader = (customTimestamp?: number) => {
  const d = (customTimestamp && customTimestamp > 0) ? new Date(customTimestamp) : new Date();
  const day = d.getDate();
  const actualMonth = d.getMonth() + 1;
  const actualYear = d.getFullYear();

  let ky = actualMonth - 1;
  let kyYear = actualYear;
  if (ky === 0) {
    ky = 12;
    kyYear = actualYear - 1;
  }
  
  return `Tiền nước  KỲ ${ky}/${kyYear}_Ngày ghi chỉ số:${day}/${actualMonth}/${actualYear}.`;
};

export const getCurrentPeriodSuffix = (customers?: Customer[], config?: SystemConfig) => {
  // 1. Kiểm tra ngày ghi chỉ số toàn cục (globalRecordDate, ví dụ "2026-10-01")
  if (config?.globalRecordDate) {
    const parts = config.globalRecordDate.split('-');
    if (parts.length === 3) {
      const recYear = parseInt(parts[0], 10);
      const recMonth = parseInt(parts[1], 10);
      let ky = recMonth - 1;
      let kyYear = recYear;
      if (ky === 0) {
        ky = 12;
        kyYear = recYear - 1;
      }
      return `Ky_${ky}_${kyYear}`;
    }
  }

  // 2. Kiểm tra nếu có khách hàng ghi số có recordDate cụ thể
  if (customers && customers.length > 0) {
    const withDate = customers.find(c => c.recordDate && c.newIndex > 0);
    if (withDate && withDate.recordDate) {
      const parts = withDate.recordDate.split('-');
      if (parts.length === 3) {
        const recYear = parseInt(parts[0], 10);
        const recMonth = parseInt(parts[1], 10);
        let ky = recMonth - 1;
        let kyYear = recYear;
        if (ky === 0) {
          ky = 12;
          kyYear = recYear - 1;
        }
        return `Ky_${ky}_${kyYear}`;
      }
    }

    // Kiểm tra timestamp updatedAt của các khách hàng có ghi số mới
    const recordedWithTime = customers.filter(c => c.newIndex > 0 && typeof c.updatedAt === 'number' && c.updatedAt > 0);
    if (recordedWithTime.length > 0) {
      const times = recordedWithTime.map(c => c.updatedAt as number);
      const latestTime = Math.max(...times);
      const d = new Date(latestTime);
      const recYear = d.getFullYear();
      const recMonth = d.getMonth() + 1;
      let ky = recMonth - 1;
      let kyYear = recYear;
      if (ky === 0) {
        ky = 12;
        kyYear = recYear - 1;
      }
      return `Ky_${ky}_${kyYear}`;
    }
  }

  // 3. Mặc định theo tháng hiện tại: Kỳ nước = Tháng ghi số - 1
  const d = new Date();
  const actualMonth = d.getMonth() + 1;
  const actualYear = d.getFullYear();

  let ky = actualMonth - 1;
  let kyYear = actualYear;
  if (ky === 0) {
    ky = 12;
    kyYear = actualYear - 1;
  }
  
  return `Ky_${ky}_${kyYear}`;
};

export const normalizeMonthYear = (monthStr: string): string => {
  if (!monthStr) return '';
  // Convert standard date string / ISO timestamp to local YYYY-MM-DD
  const rawStr = String(monthStr).trim();
  if (/^\d{2}\/\d{4}$/.test(rawStr)) {
    return rawStr;
  }
  if (/^\d{1,2}\/\d{4}$/.test(rawStr)) {
    const [m, y] = rawStr.split('/');
    return `${m.padStart(2, '0')}/${y}`;
  }
  const normDate = normalizeDate(rawStr); // handles timezone to local YYYY-MM-DD
  const parts = normDate.split('-');
  if (parts.length === 3) {
    return `${parts[1]}/${parts[0]}`; // MM/YYYY
  }
  return rawStr;
};

export const generateVietQrUrl = (bankId: string, accountNo: string, amount: number, customerName: string) => {
  const amountVnd = Math.max(0, Math.round(amount));
  const cleanName = normalizeString(customerName).toUpperCase();
  const addInfo = `TT Nuoc ${cleanName}`.substring(0, 25);
  return `https://img.vietqr.io/image/${bankId}-${accountNo}-compact.png?amount=${amountVnd}&addInfo=${encodeURIComponent(addInfo)}`;
};

export const exportToExcel = async (customers: Customer[], fileName: string = 'Bao_Cao') => {
  const XLSX = await getXLSX();
  const header = ["Mã KH", "KHÁCH HÀNG", "ĐỊA CHỈ", "ĐIỆN THOẠI", "CHỈ SỐ MỚI", "CHỈ SỐ CŨ", "M3", "THÀNH TIỀN", "NỢ CŨ", "THANH TOÁN", "NỢ LẠI", "LẮP ĐẶT", "ĐỒNG HỒ PHỤ", "MST VAT", "EMAIL VAT", "TÊN CÔNG TY VAT", "ĐK VAT"];
  
  const sorted = [...customers].sort((a, b) => String(a.maKH).localeCompare(String(b.maKH), undefined, { numeric: true, sensitivity: 'base' }));
  
  const isKyMoi = fileName.startsWith('Ky_Moi');
  
  const data = sorted.map(c => {
    // Hiển thị tất cả các số điện thoại hiện có, phân cách bởi dấu gạch chéo
    const phones = [c.phone, c.phoneTenant, c.phoneLandlord]
      .filter(p => p && String(p).trim() !== "")
      .filter((v, i, a) => a.indexOf(v) === i); // Lấy giá trị duy nhất
    const dp = phones.join(" / ");

    // Sử dụng Zero-width space (\u200B) để ngăn Excel tự động định dạng ngày tháng mà không làm lộ dấu nháy đơn
    const safeMaKH = c.maKH ? `\u200B${c.maKH}` : "";
    const safeAddress = c.address ? `\u200B${c.address}` : "";
    const safePhone = dp ? `\u200B${dp}` : "";
    
    const safeVatTaxCode = c.vatTaxCode ? `\u200B${c.vatTaxCode}` : "";
    const safeVatEmail = c.vatEmail ? `\u200B${c.vatEmail}` : "";
    const safeVatCompanyName = c.vatCompanyName ? `\u200B${c.vatCompanyName}` : "";

    return [
      { v: safeMaKH, t: 's' },
      c.name, 
      { v: safeAddress, t: 's' }, 
      { v: safePhone, t: 's' }, 
      c.newIndex || "", 
      c.oldIndex || 0, 
      c.volume || "", 
      Math.round(c.amount) || "", 
      Math.round(c.oldDebt) || 0, 
      Math.round(c.paid) || "", 
      isKyMoi ? "" : (Math.round(c.balance) || ""),
      c.installDate || "",
      c.isSubMeter ? "X" : "",
      { v: safeVatTaxCode, t: 's' },
      { v: safeVatEmail, t: 's' },
      { v: safeVatCompanyName, t: 's' },
      c.isVatRegistered ? "X" : ""
    ];
  });

  // Add summary row
  const totalVolume = sorted.filter(c => !c.isSubMeter).reduce((sum, c) => sum + (c.volume || 0), 0);
  const totalAmount = sorted.filter(c => !c.isSubMeter).reduce((sum, c) => sum + (c.amount || 0), 0);
  const totalOldDebt = sorted.filter(c => !c.isSubMeter).reduce((sum, c) => sum + (c.oldDebt || 0), 0);
  const totalPaid = sorted.filter(c => !c.isSubMeter).reduce((sum, c) => sum + (c.paid || 0), 0);
  const totalBalance = sorted.filter(c => !c.isSubMeter).reduce((sum, c) => sum + (c.balance || 0), 0);

  data.push([
    "TỔNG CỘNG", "", "", "", "", "", totalVolume, Math.round(totalAmount), Math.round(totalOldDebt), Math.round(totalPaid), isKyMoi ? "" : Math.round(totalBalance), "", "", "", "", "", ""
  ]);
  
  const ws = XLSX.utils.aoa_to_sheet([header, ...data]);
  
  try {
    // Force specific columns to be text type and add styling
    const range = XLSX.utils.decode_range(ws['!ref'] || 'A1');
    for (let R = range.s.r + 1; R <= range.e.r; ++R) {
      // Check if it's the summary row (last row)
      const isSummaryRow = R === range.e.r;

      if (isSummaryRow) {
        // Bold the entire summary row
        for (let C = range.s.c; C <= range.e.c; ++C) {
          const cellRef = XLSX.utils.encode_cell({r: R, c: C});
          if (ws[cellRef]) {
            ws[cellRef].s = { font: { bold: true }, fill: { fgColor: { rgb: "F1F5F9" } } };
          }
        }
        continue;
      }

      const customer = sorted[R - 1];
      if (!customer) continue;
      const isZalo = !!(customer.isZalo || customer.isZaloFriend);
      
      // Style the "KHÁCH HÀNG" column (Col 1)
      const nameCellRef = XLSX.utils.encode_cell({r: R, c: 1});
      if (ws[nameCellRef] && isZalo) {
        ws[nameCellRef].s = {
          font: { bold: true }
        };
      }

      // Mã KH (Col 0), Địa chỉ (Col 2), Điện thoại (Col 3), MST VAT (Col 13), Email VAT (Col 14), Tên CT VAT (Col 15)
      [0, 2, 3, 13, 14, 15].forEach(C => {
        const cellRef = XLSX.utils.encode_cell({r: R, c: C});
        if (ws[cellRef]) {
          ws[cellRef].t = 's'; // Force string type
          ws[cellRef].z = '@'; // Force text format
        }
      });
    }
  } catch (styleErr) {
    console.warn("Lỗi khi thêm định dạng/style cho Excel (sẽ bỏ qua style):", styleErr);
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Data");
  XLSX.writeFile(wb, `${fileName}_${new Date().toISOString().slice(0, 10)}.xlsx`);
};

export const exportReserveFundToExcel = async (customers: Customer[], rate: number, fileName: string = 'Quy_Du_Phong') => {
  const XLSX = await getXLSX();
  const header = ["Mã KH", "KHÁCH HÀNG", "ĐỊA CHỈ", "ĐIỆN THOẠI", "CHỈ SỐ MỚI", "CHỈ SỐ CŨ", "M3 (GIẢM 1)", "THÀNH TIỀN", "NỢ CŨ", "THANH TOÁN", "NỢ LẠI", "LẮP ĐẶT", "ĐỒNG HỒ PHỤ"];
  
  const sorted = [...customers].sort((a, b) => String(a.maKH).localeCompare(String(b.maKH), undefined, { numeric: true, sensitivity: 'base' }));
  
  const data = sorted.map(c => {
    const phones = [c.phone, c.phoneTenant, c.phoneLandlord]
      .filter(p => p && String(p).trim() !== "")
      .filter((v, i, a) => a.indexOf(v) === i);
    const dp = phones.join(" / ");

    const safeMaKH = c.maKH ? `\u200B${c.maKH}` : "";
    const safeAddress = c.address ? `\u200B${c.address}` : "";
    const safePhone = dp ? `\u200B${dp}` : "";

    // Giảm trừ 1 m3 cho mỗi khách hàng (chỉ giảm khi sản lượng thực tế > 0)
    const originalVol = c.volume || 0;
    const deductedVol = originalVol > 0 ? originalVol - 1 : 0;
    const deductedAmt = deductedVol * rate;
    
    // Bỏ 1 m3 (tương đương với tiền 18,000đ) ra ngoài luôn khỏi số tiền thanh toán nếu có tiêu thụ nước thực tế
    const deductedPaid = (originalVol > 0 && c.paid > 0) ? Math.max(0, c.paid - rate) : c.paid;
    
    // Nợ lại báo cáo = (Thành tiền đã giảm + Nợ cũ) - Đã thanh toán báo cáo
    const deductedBal = (deductedAmt + c.oldDebt) - deductedPaid;

    return [
      { v: safeMaKH, t: 's' },
      c.name, 
      { v: safeAddress, t: 's' }, 
      { v: safePhone, t: 's' }, 
      c.newIndex || "", 
      c.oldIndex || 0, 
      deductedVol, 
      Math.round(deductedAmt) || 0, 
      Math.round(c.oldDebt) || 0, 
      Math.round(deductedPaid) || "", 
      Math.round(deductedBal) || "",
      c.installDate || "",
      c.isSubMeter ? "X" : ""
    ];
  });

  // Tính tổng hàng cộng dưới cùng
  // Sản lượng cộng dồn không cộng đồng hồ phụ (isSubMeter) theo nghiệp vụ của app
  const totalVolume = sorted.filter(c => !c.isSubMeter).reduce((sum, c) => {
    const originalVol = c.volume || 0;
    const deductedVol = originalVol > 0 ? originalVol - 1 : 0;
    return sum + deductedVol;
  }, 0);

  const totalAmount = sorted.filter(c => !c.isSubMeter).reduce((sum, c) => {
    const originalVol = c.volume || 0;
    const deductedVol = originalVol > 0 ? originalVol - 1 : 0;
    return sum + (deductedVol * rate);
  }, 0);

  const totalOldDebt = sorted.filter(c => !c.isSubMeter).reduce((sum, c) => sum + (c.oldDebt || 0), 0);
  
  const totalPaid = sorted.filter(c => !c.isSubMeter).reduce((sum, c) => {
    const originalVol = c.volume || 0;
    const deductedPaid = (originalVol > 0 && c.paid > 0) ? Math.max(0, c.paid - rate) : c.paid;
    return sum + deductedPaid;
  }, 0);

  const totalBalance = sorted.filter(c => !c.isSubMeter).reduce((sum, c) => {
    const originalVol = c.volume || 0;
    const deductedVol = originalVol > 0 ? originalVol - 1 : 0;
    const deductedAmt = deductedVol * rate;
    const deductedPaid = (originalVol > 0 && c.paid > 0) ? Math.max(0, c.paid - rate) : c.paid;
    const deductedBal = (deductedAmt + (c.oldDebt || 0)) - deductedPaid;
    return sum + deductedBal;
  }, 0);

  data.push([
    "TỔNG CỘNG", "", "", "", "", "", totalVolume, Math.round(totalAmount), Math.round(totalOldDebt), Math.round(totalPaid), Math.round(totalBalance)
  ]);
  
  const ws = XLSX.utils.aoa_to_sheet([header, ...data]);
  
  try {
    const range = XLSX.utils.decode_range(ws['!ref'] || 'A1');
    for (let R = range.s.r + 1; R <= range.e.r; ++R) {
      const isSummaryRow = R === range.e.r;

      if (isSummaryRow) {
        for (let C = range.s.c; C <= range.e.c; ++C) {
          const cellRef = XLSX.utils.encode_cell({r: R, c: C});
          if (ws[cellRef]) {
            ws[cellRef].s = { font: { bold: true }, fill: { fgColor: { rgb: "F1F5F9" } } };
          }
        }
        continue;
      }

      const customer = sorted[R - 1];
      if (!customer) continue;
      const isZalo = !!(customer.isZalo || customer.isZaloFriend);
      
      const nameCellRef = XLSX.utils.encode_cell({r: R, c: 1});
      if (ws[nameCellRef] && isZalo) {
        ws[nameCellRef].s = {
          font: { bold: true }
        };
      }

      [0, 2, 3].forEach(C => {
        const cellRef = XLSX.utils.encode_cell({r: R, c: C});
        if (ws[cellRef]) {
          ws[cellRef].t = 's';
          ws[cellRef].z = '@';
        }
      });
    }
  } catch (styleErr) {
    console.warn("Lỗi khi thêm định dạng/style cho Excel:", styleErr);
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Data");
  XLSX.writeFile(wb, `${fileName}_${new Date().toISOString().slice(0, 10)}.xlsx`);
};

export const exportDailyToExcel = async (readings: DailySupplyReading[], fileName: string = 'Theo_Doi_Hang_Ngay') => {
  const XLSX = await getXLSX();
  const header = ["NGÀY", "GIỜ", "CHỈ SỐ ĐH1", "TIÊU THỤ ĐH1 (m3)", "CHỈ SỐ ĐH2", "TIÊU THỤ ĐH2 (m3)", "TỔNG TIÊU THỤ (m3)", "GHI CHÚ"];
  
  // Sort by date (descending like in the UI)
  const sorted = [...readings].sort((a, b) => b.date.localeCompare(a.date) || (b.time || "").localeCompare(a.time || ""));

  const data = sorted.map(r => {
    const parts = r.date.split('-');
    const dateFormatted = parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : r.date;
    return [
      dateFormatted,
      normalizeTime(r.time),
      r.master1 || 0,
      r.consumption1 || 0,
      r.master2 || 0,
      r.consumption2 || 0,
      (r.consumption1 || 0) + (r.consumption2 || 0),
      r.notes || ""
    ];
  });

  const ws = XLSX.utils.aoa_to_sheet([header, ...data]);
  
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Dữ liệu");
  XLSX.writeFile(wb, `${fileName}_${new Date().toISOString().slice(0, 10)}.xlsx`);
};

export const exportVatToExcel = async (customers: Customer[], fileName: string = 'Bao_Cao_DK_VAT') => {
  const XLSX = await getXLSX();
  const header = ["Mã KH", "KHÁCH HÀNG", "ĐỊA CHỈ", "ĐIỆN THOẠI", "MÃ SỐ THUẾ (VAT)", "EMAIL NHẬN HÓA ĐƠN", "TÊN CÔNG TY / HỘ KINH DOANH", "BỘ DANH BỘ"];
  
  // Lọc chỉ những khách hàng đã đăng ký nhận VAT
  const vatCustomers = customers.filter(c => c.isVatRegistered || c.vatTaxCode || c.vatEmail);
  const sorted = [...vatCustomers].sort((a, b) => {
    // Sắp xếp theo listType trước, sau đó theo maKH
    if (a.listType !== b.listType) {
      return a.listType.localeCompare(b.listType);
    }
    return String(a.maKH).localeCompare(String(b.maKH), undefined, { numeric: true, sensitivity: 'base' });
  });
  
  const data = sorted.map(c => {
    const phones = [c.phone, c.phoneTenant, c.phoneLandlord]
      .filter(p => p && String(p).trim() !== "")
      .filter((v, i, a) => a.indexOf(v) === i);
    const dp = phones.join(" / ");

    const safeMaKH = c.maKH ? `\u200B${c.maKH}` : "";
    const safeAddress = c.address ? `\u200B${c.address}` : "";
    const safePhone = dp ? `\u200B${dp}` : "";
    const safeVatTaxCode = c.vatTaxCode ? `\u200B${c.vatTaxCode}` : "";
    const safeVatEmail = c.vatEmail ? `\u200B${c.vatEmail}` : "";
    const safeVatCompanyName = c.vatCompanyName ? `\u200B${c.vatCompanyName}` : "";

    return [
      { v: safeMaKH, t: 's' },
      c.name, 
      { v: safeAddress, t: 's' }, 
      { v: safePhone, t: 's' }, 
      { v: safeVatTaxCode, t: 's' },
      { v: safeVatEmail, t: 's' },
      { v: safeVatCompanyName, t: 's' },
      c.listType === 'list1' ? "BỘ 01" : "BỘ 02"
    ];
  });

  const ws = XLSX.utils.aoa_to_sheet([header, ...data]);
  
  try {
    const range = XLSX.utils.decode_range(ws['!ref'] || 'A1');
    for (let R = range.s.r + 1; R <= range.e.r; ++R) {
      // Mã KH (Col 0), Địa chỉ (Col 2), Điện thoại (Col 3), MST VAT (Col 4), Email VAT (Col 5), Tên CT VAT (Col 6)
      [0, 2, 3, 4, 5, 6].forEach(C => {
        const cellRef = XLSX.utils.encode_cell({r: R, c: C});
        if (ws[cellRef]) {
          ws[cellRef].t = 's';
          ws[cellRef].z = '@';
        }
      });
    }
  } catch (styleErr) {
    console.warn("Lỗi định dạng cột Excel VAT:", styleErr);
  }

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Đăng ký VAT");
  XLSX.writeFile(wb, `${fileName}_${new Date().toISOString().slice(0, 10)}.xlsx`);
};

export const parseExcelFile = async (file: File, listType: 'list1' | 'list2', rate: number): Promise<Customer[]> => {
  const XLSX = await getXLSX();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const ws = workbook.Sheets[workbook.SheetNames[0]];
        // Use raw: false to get formatted strings (prevents Excel date serial numbers for addresses)
        const json: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "", raw: false });
        
        let headerRowIndex = -1;
        let colMap: Record<string, number> = {
          maKH: 0, name: 1, address: 2, phone: 3, newIndex: 4, oldIndex: 5, oldDebt: 8, paid: 9, zalo: 11, installDate: -1, isSubMeter: -1,
          vatTaxCode: -1, vatEmail: -1, vatCompanyName: -1, isVatRegistered: -1
        };

        // Tim hang tieu de va tu dong mapping cot theo ten
        for (let r = 0; r < 20; r++) {
          const row = json[r];
          if (row && row.some(cell => {
            const t = String(cell || "").toUpperCase();
            return t.includes("STT") || t.includes("MÃ KH");
          })) {
            headerRowIndex = r;
            row.forEach((cell, idx) => {
              const text = String(cell || "").toUpperCase();
              if (text.includes("STT") || text.includes("MÃ KH")) colMap.maKH = idx;
              else if (text.includes("KHÁCH") || text.includes("TÊN")) colMap.name = idx;
              else if (text.includes("ĐỊA CHỈ")) colMap.address = idx;
              else if (text.includes("THOẠI") || text.includes("ĐT")) colMap.phone = idx;
              else if (text.includes("MỚI")) colMap.newIndex = idx;
              else if (text.includes("NỢ CŨ") || text.includes("NỢ KỲ")) colMap.oldDebt = idx;
              else if (text.includes("CŨ") && !text.includes("NỢ")) colMap.oldIndex = idx;
              else if (text.includes("THANH TOÁN") || text.includes("ĐÃ TRẢ") || text.includes("THU")) colMap.paid = idx;
              else if (text.includes("ZALO")) colMap.zalo = idx;
              else if (text.includes("LẮP ĐẶT") || text.includes("INSTALL")) colMap.installDate = idx;
              else if (text.includes("PHỤ") || text.includes("SUB")) colMap.isSubMeter = idx;
              else if (text.includes("MST") || text.includes("TAX")) colMap.vatTaxCode = idx;
              else if (text.includes("EMAIL") && text.includes("VAT")) colMap.vatEmail = idx;
              else if (text.includes("CÔNG TY") || text.includes("COMPANY")) colMap.vatCompanyName = idx;
              else if (text.includes("ĐK VAT") || text.includes("ĐĂNG KÝ VAT")) colMap.isVatRegistered = idx;
            });
            break;
          }
        }

        const start = headerRowIndex !== -1 ? headerRowIndex + 1 : 4;
        const res: Customer[] = [];
        for (let i = start; i < json.length; i++) {
          const row = json[i];
          if (!row) continue;
          
          const maKH = String(row[colMap.maKH] || "").trim();
          
          // Neu Mã KH khong hop le thi bo qua
          if (!maKH || maKH === "0") continue;

          const nameVal = String(row[colMap.name] || "").trim();
          const cleanMaKH = maKH.replace(/[\u200B\s]/g, "").toUpperCase();
          const cleanName = nameVal.replace(/[\u200B\s]/g, "").toUpperCase();

          // Bỏ qua các hàng TỔNG CỘNG hoặc có chứa từ khóa Tổng cộng
          if (cleanMaKH.includes("TỔNG") || cleanMaKH.includes("CỘNG") || cleanMaKH.includes("TONG") || cleanMaKH.includes("CONG") ||
              cleanName.includes("TỔNG CỘNG") || cleanName.includes("TONG CONG") || cleanName === "TỔNG" || cleanName === "CỘNG") {
            continue;
          }
          
          const phone = String(row[colMap.phone] || "").trim();
          
          let finalId = `xl-${maKH}-${listType}`;
          let dupCount = 1;
          while (res.some(c => c.id === finalId)) {
            finalId = `xl-${maKH}-${listType}-dup${dupCount}`;
            dupCount++;
          }

          res.push(calculateRow({
            id: finalId,
            maKH: maKH,
            name: nameVal,
            address: String(row[colMap.address] || ""),
            phone: phone,
            phoneTenant: phone,
            newIndex: parseSafe(row[colMap.newIndex]),
            oldIndex: parseSafe(row[colMap.oldIndex]),
            oldDebt: parseSafe(row[colMap.oldDebt]),
            paid: parseSafe(row[colMap.paid]),
            listType,
            isZalo: String(row[colMap.zalo] || "").toUpperCase() === "X",
            installDate: colMap.installDate !== -1 ? String(row[colMap.installDate] || "").trim() : "",
            isSubMeter: colMap.isSubMeter !== -1 ? parseSafeBool(row[colMap.isSubMeter]) : false,
            vatTaxCode: colMap.vatTaxCode !== -1 ? String(row[colMap.vatTaxCode] || "").trim().replace(/[\u200B]/g, "") : "",
            vatEmail: colMap.vatEmail !== -1 ? String(row[colMap.vatEmail] || "").trim().replace(/[\u200B]/g, "") : "",
            vatCompanyName: colMap.vatCompanyName !== -1 ? String(row[colMap.vatCompanyName] || "").trim().replace(/[\u200B]/g, "") : "",
            isVatRegistered: colMap.isVatRegistered !== -1 ? parseSafeBool(row[colMap.isVatRegistered]) : false
          }, rate));
        }
        resolve(res);
      } catch (err) { reject(err); }
    };
    reader.readAsArrayBuffer(file);
  });
};

export const parseDailySupplyExcelFile = async (file: File): Promise<Omit<DailySupplyReading, 'id' | 'updatedAt' | 'consumption1' | 'consumption2'>[]> => {
  const XLSX = await getXLSX();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const ws = workbook.Sheets[workbook.SheetNames[0]];
        const json: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "", raw: false });
        
        let headerRowIndex = -1;
        let colMap = {
          date: -1,
          time: -1,
          master1: -1,
          master2: -1,
          notes: -1
        };

        // Tim hang tieu de va tu dong mapping cot theo ten
        for (let r = 0; r < Math.min(20, json.length); r++) {
          const row = json[r];
          if (row && row.some(cell => {
            const t = String(cell || "").toUpperCase();
            return t.includes("NGÀY") || t.includes("CHỈ SỐ") || t.includes("ĐỒNG HỒ");
          })) {
            headerRowIndex = r;
            row.forEach((cell, idx) => {
              const text = String(cell || "").trim().toUpperCase();
              if (text === "NGÀY" || text === "DATE" || text.includes("NGÀY / GIỜ") || text.includes("NGÀY/GIỜ")) {
                colMap.date = idx;
              } else if (text === "GIỜ" || text === "TIME") {
                colMap.time = idx;
              } else if (text.includes("CHỈ SỐ ĐH1") || text.includes("ĐH1") || text.includes("M1") || text.includes("ĐỒNG HỒ 1") || text.includes("SỐ 1") || (text.includes("CHỈ SỐ") && (text.includes("1") || text.includes("I")))) {
                if (colMap.master1 === -1) colMap.master1 = idx;
              } else if (text.includes("CHỈ SỐ ĐH2") || text.includes("ĐH2") || text.includes("M2") || text.includes("ĐỒNG HỒ 2") || text.includes("SỐ 2") || (text.includes("CHỈ SỐ") && (text.includes("2") || text.includes("II")))) {
                if (colMap.master2 === -1) colMap.master2 = idx;
              } else if (text.includes("GHI CHÚ") || text.includes("NOTE") || text.includes("NOTES")) {
                colMap.notes = idx;
              }
            });
            break;
          }
        }

        // Fallback standard columns if header not found explicitly:
        if (colMap.date === -1) colMap.date = 0;
        if (colMap.time === -1) colMap.time = 1;
        if (colMap.master1 === -1) colMap.master1 = 2;
        if (colMap.master2 === -1) colMap.master2 = 4;
        if (colMap.notes === -1) colMap.notes = 7;

        const start = headerRowIndex !== -1 ? headerRowIndex + 1 : 1;
        const res: Omit<DailySupplyReading, 'id' | 'updatedAt' | 'consumption1' | 'consumption2'>[] = [];
        
        for (let i = start; i < json.length; i++) {
          const row = json[i];
          if (!row || row.length === 0) continue;
          
          let rawDateVal = row[colMap.date];
          let rawTimeVal = colMap.time !== -1 ? row[colMap.time] : "";
          
          if (!rawDateVal) continue;
          
          let parsedDate = "";
          let parsedTime = "";
          const dateStr = String(rawDateVal).trim();
          
          if (dateStr.toUpperCase().includes("TỔNG") || dateStr.toUpperCase().includes("CỘNG") || dateStr.toUpperCase() === "NGÀY") {
            continue;
          }

          const dateTimeMatch = dateStr.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})$/);
          if (dateTimeMatch) {
            const day = dateTimeMatch[1].padStart(2, '0');
            const month = dateTimeMatch[2].padStart(2, '0');
            const year = dateTimeMatch[3];
            parsedDate = `${year}-${month}-${day}`;
            parsedTime = `${dateTimeMatch[4].padStart(2, '0')}:${dateTimeMatch[5]}`;
          } else {
            parsedDate = parseExcelDate(rawDateVal);
            parsedTime = rawTimeVal ? normalizeTime(rawTimeVal) : "";
          }

          if (!parsedDate) continue;

          const m1Val = parseSafe(row[colMap.master1]);
          const m2Val = parseSafe(row[colMap.master2]);
          const notesVal = colMap.notes !== -1 ? String(row[colMap.notes] || "").trim() : "";

          if (m1Val === 0 && m2Val === 0) continue;

          res.push({
            date: parsedDate,
            time: parsedTime || "00:00",
            master1: m1Val,
            master2: m2Val,
            notes: notesVal
          });
        }
        resolve(res);
      } catch (err) { reject(err); }
    };
    reader.readAsArrayBuffer(file);
  });
};

const parseExcelDate = (val: any): string => {
  if (!val) return "";
  const str = String(val).trim();
  if (!str) return "";
  return normalizeDate(str);
};

export const parseGroupExcelFile = async (file: File): Promise<GroupMember[]> => {
  const XLSX = await getXLSX();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const ws = workbook.Sheets[workbook.SheetNames[0]];
        // Use raw: false to get formatted strings
        const rows: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: "", raw: false });
        
        const members: GroupMember[] = [];
        let currentDB: 'list1' | 'list2' = 'list1';
        let startRow = 0;

        for (let r = 0; r < 20; r++) {
            const cellVal = String(rows[r] && rows[r][0] || "").toUpperCase();
            if (cellVal.includes("STT") || cellVal.includes("MÃ KH")) {
                startRow = r + 1;
                break;
            }
        }
        if (startRow === 0) startRow = 4;

        for (let i = startRow; i < rows.length; i++) {
          const row = rows[i];
          if (!row || row.length < 1) continue;

          const colA = String(row[0] || "").trim();
          const colL = String(row[11] || "").trim().toUpperCase();

          if (colL.includes("DB1")) currentDB = 'list1';
          else if (colL.includes("DB2")) currentDB = 'list2';

          const maKH = colA;
          if (maKH && maKH !== "0" && !maKH.toUpperCase().includes("CỘNG")) {
            members.push({ maKH, source: currentDB });
          }
        }
        resolve(members);
      } catch (err) { reject(err); }
    };
    reader.readAsArrayBuffer(file);
  });
};

export const getMeterStatus = (installDate?: string) => {
  if (!installDate) return { monthsLeft: 60, status: 'unknown' as const };
  
  const [year, month] = installDate.split('-').map(Number);
  const install = new Date(year, month - 1);
  const now = new Date();
  
  const diffMonths = (now.getFullYear() - install.getFullYear()) * 12 + (now.getMonth() - install.getMonth());
  const monthsLeft = 60 - diffMonths;
  
  let status: 'ok' | 'warning' | 'danger' | 'unknown' = 'ok';
  if (monthsLeft <= 0) status = 'danger';
  else if (monthsLeft <= 6) status = 'warning';
  
  return { monthsLeft, status };
};

export const suggestNextMaKH = (customers: Customer[], listType: 'list1' | 'list2', afterMaKH?: string) => {
  const list = customers
    .filter(c => c.listType === listType)
    .sort((a, b) => String(a.maKH).localeCompare(String(b.maKH), undefined, { numeric: true, sensitivity: 'base' }));
  
  if (!afterMaKH) {
    if (list.length === 0) return listType === 'list1' ? '1001' : '2001';
    
    // Find absolute max numeric part
    let maxNum = listType === 'list1' ? 1000 : 2000;
    list.forEach(c => {
      if (c.maKH) {
        const m = String(c.maKH).match(/^(\d+)/);
        if (m) {
          const n = parseInt(m[1]);
          if (n > maxNum) maxNum = n;
        }
      }
    });
    return (maxNum + 1).toString();
  }

  // Suggesting after a specific Mã KH (insertion logic)
  const baseMatch = String(afterMaKH).match(/^(\d+)([A-Z]*)$/);
  if (!baseMatch) return afterMaKH + 'A';
  
  const baseNum = baseMatch[1];
  const existingWithBase = list
    .filter(c => c.maKH.startsWith(baseNum))
    .map(c => c.maKH.substring(baseNum.length))
    .filter(s => /^[A-Z]*$/.test(s));
  
  if (existingWithBase.length === 0 || (existingWithBase.length === 1 && existingWithBase[0] === "")) {
    return baseNum + 'A';
  }
  
  existingWithBase.sort();
  const lastSuffix = existingWithBase[existingWithBase.length - 1];
  if (lastSuffix === "") return baseNum + 'A';
  
  const lastCharCode = lastSuffix.charCodeAt(lastSuffix.length - 1);
  const nextChar = String.fromCharCode(lastCharCode + 1);
  return baseNum + nextChar;
};

export const exportLossPeriodReportToExcel = async (
  record: LossRecord,
  readings: DailySupplyReading[] = [],
  fileName: string = 'Bao_Cao_That_Thoat'
) => {
  if (!record) {
    throw new Error("Không tìm thấy dữ liệu bản ghi thất thoát.");
  }
  const XLSX = await getXLSX();
  
  // Helper to extract month-year from reading date (supports YYYY-MM-DD or DD/MM/YYYY)
  const getMonthYearKeyForPeriod = (dateStr: string) => {
    return normalizeMonthYear(dateStr || '');
  };

  const monthKey = normalizeMonthYear(record.month || '');
  // Filter readings that belong to the month of the record
  const safeReadings = Array.isArray(readings) ? readings : [];
  const filteredReadings = safeReadings
    .filter(r => r && r.date && getMonthYearKeyForPeriod(r.date) === monthKey)
    .sort((a, b) => (a.date || '').localeCompare(b.date || '') || (a.time || '').localeCompare(b.time || ''));

  const m1New = parseSafe(record.master1New);
  const m1Old = parseSafe(record.master1Old);
  const m2New = parseSafe(record.master2New);
  const m2Old = parseSafe(record.master2Old);
  const l1Vol = parseSafe(record.list1Volume);
  const l2Vol = parseSafe(record.list2Volume);

  const supply1 = m1New - m1Old;
  const supply2 = m2New - m2Old;
  const totalSupply = supply1 + supply2;
  const totalConsumption = l1Vol + l2Vol;
  const lossVolume = totalSupply - totalConsumption;
  const lossPercent = totalSupply > 0 ? (lossVolume / totalSupply) * 100 : 0;

  const getGhiNgayStr = (monthStr: string) => {
    if (!monthStr || !monthStr.includes('/')) return '';
    const parts = monthStr.split('/');
    let m = parseInt(parts[0], 10);
    let y = parseInt(parts[1], 10);
    if (isNaN(m) || isNaN(y)) return '';
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
    return `1/${m}/${y}`;
  };

  const ghiNgayValue = getGhiNgayStr(record.month) || record.month || "";

  // Helper to construct cell objects safely for xlsx-js-style
  const cell = (v: any, s?: any, typeOverride?: string) => {
    const val = (v === undefined || v === null) ? "" : v;
    let t = typeOverride;
    if (!t) {
      if (typeof val === 'number') t = 'n';
      else t = 's';
    }
    return s ? { v: val, s, t } : { v: val, t };
  };

  // Monochrome / Black-and-white print-optimized styles
  const sTitle = {
    font: { name: "Arial", size: 12, bold: true, color: { rgb: "000000" } },
    alignment: { horizontal: "center", vertical: "center" }
  };
  const sSub = {
    font: { name: "Arial", size: 8.5, italic: true, color: { rgb: "333333" } },
    alignment: { horizontal: "center", vertical: "center" }
  };
  const sSection = {
    font: { name: "Arial", size: 9.5, bold: true, color: { rgb: "000000" } },
    fill: { fgColor: { rgb: "F1F5F9" } }, // Slate-100, soft light gray for clean laser printing
    alignment: { vertical: "center" },
    border: {
      top: { style: "thin", color: { rgb: "94A3B8" } },
      bottom: { style: "thin", color: { rgb: "94A3B8" } }
    }
  };
  const sHeader = {
    font: { name: "Arial", size: 9, bold: true, color: { rgb: "FFFFFF" } },
    fill: { fgColor: { rgb: "334155" } }, // Slate-700 (solid dark charcoal/black for text readability)
    alignment: { horizontal: "center", vertical: "center" },
    border: {
      top: { style: "thin", color: { rgb: "1E293B" } },
      bottom: { style: "thin", color: { rgb: "1E293B" } },
      left: { style: "thin", color: { rgb: "1E293B" } },
      right: { style: "thin", color: { rgb: "1E293B" } }
    }
  };
  const sNormal = {
    font: { name: "Arial", size: 9 },
    alignment: { vertical: "center" },
    border: {
      top: { style: "thin", color: { rgb: "E2E8F0" } },
      bottom: { style: "thin", color: { rgb: "E2E8F0" } },
      left: { style: "thin", color: { rgb: "E2E8F0" } },
      right: { style: "thin", color: { rgb: "E2E8F0" } }
    }
  };
  const sBold = {
    font: { name: "Arial", size: 9, bold: true },
    alignment: { vertical: "center" },
    border: {
      top: { style: "thin", color: { rgb: "CBD5E1" } },
      bottom: { style: "thin", color: { rgb: "CBD5E1" } },
      left: { style: "thin", color: { rgb: "CBD5E1" } },
      right: { style: "thin", color: { rgb: "CBD5E1" } }
    }
  };
  const sRight = {
    font: { name: "Arial", size: 9 },
    alignment: { horizontal: "right", vertical: "center" },
    border: {
      top: { style: "thin", color: { rgb: "E2E8F0" } },
      bottom: { style: "thin", color: { rgb: "E2E8F0" } },
      left: { style: "thin", color: { rgb: "E2E8F0" } },
      right: { style: "thin", color: { rgb: "E2E8F0" } }
    }
  };
  const sRightBold = {
    font: { name: "Arial", size: 9, bold: true },
    alignment: { horizontal: "right", vertical: "center" },
    border: {
      top: { style: "thin", color: { rgb: "CBD5E1" } },
      bottom: { style: "thin", color: { rgb: "CBD5E1" } },
      left: { style: "thin", color: { rgb: "CBD5E1" } },
      right: { style: "thin", color: { rgb: "CBD5E1" } }
    }
  };
  const sCenter = {
    font: { name: "Arial", size: 9 },
    alignment: { horizontal: "center", vertical: "center" },
    border: {
      top: { style: "thin", color: { rgb: "E2E8F0" } },
      bottom: { style: "thin", color: { rgb: "E2E8F0" } },
      left: { style: "thin", color: { rgb: "E2E8F0" } },
      right: { style: "thin", color: { rgb: "E2E8F0" } }
    }
  };
  const sLossAlert = {
    font: { name: "Arial", size: 9, bold: true, color: { rgb: "000000" } },
    fill: { fgColor: { rgb: "E2E8F0" } }, // Solid light gray background for high-contrast alert printing
    alignment: { horizontal: "right", vertical: "center" },
    border: {
      top: { style: "medium", color: { rgb: "000000" } },
      bottom: { style: "medium", color: { rgb: "000000" } },
      left: { style: "medium", color: { rgb: "000000" } },
      right: { style: "medium", color: { rgb: "000000" } }
    }
  };
  const sLossOK = {
    font: { name: "Arial", size: 9, bold: true, color: { rgb: "000000" } },
    fill: { fgColor: { rgb: "F8FAFC" } },
    alignment: { horizontal: "right", vertical: "center" },
    border: {
      top: { style: "thin", color: { rgb: "475569" } },
      bottom: { style: "thin", color: { rgb: "475569" } },
      left: { style: "thin", color: { rgb: "475569" } },
      right: { style: "thin", color: { rgb: "475569" } }
    }
  };

  const rows: any[] = [];
  const merges: any[] = [];

  // TITLE ROW (Row 0)
  rows.push([
    cell(`BÁO CÁO THẤT THOÁT NƯỚC KỲ ${record.period || '1'}_GHI NGÀY ${ghiNgayValue}`, sTitle),
    "", "", "", "", "", "", ""
  ]);
  merges.push({ s: { r: 0, c: 0 }, e: { r: 0, c: 7 } });

  // SUBTITLE ROW (Row 1)
  rows.push([
    cell(`Thời gian xuất báo cáo: ${new Date().toLocaleDateString('vi-VN')} ${new Date().toLocaleTimeString('vi-VN')} | Đơn vị: m³`, sSub),
    "", "", "", "", "", "", ""
  ]);
  merges.push({ s: { r: 1, c: 0 }, e: { r: 1, c: 7 } });

  rows.push(["", "", "", "", "", "", "", ""]); // Spacing (Row 2)

  // SECTION I: HAO HỤT CHUNG (Row 3)
  rows.push([
    cell("  I. TỔNG QUAN HAO HỤT CHUNG", sSection),
    "", "", "", "", "", "", ""
  ]);
  merges.push({ s: { r: 3, c: 0 }, e: { r: 3, c: 7 } });

  // Columns for Summary Stats Header (Row 4) - Merging Col A, B, C for clean description alignment
  rows.push([
    cell("Chỉ số đánh giá", sHeader),
    "", "", // Merged with A
    cell("Giá trị (m³)", sHeader),
    cell("Tỷ lệ (%)", sHeader),
    cell("Ghi chú thành phần", sHeader),
    "", "" // Merged with F
  ]);
  merges.push({ s: { r: 4, c: 0 }, e: { r: 4, c: 2 } });
  merges.push({ s: { r: 4, c: 5 }, e: { r: 4, c: 7 } });

  const customLossStyle = lossPercent > 10 ? sLossAlert : sLossOK;

  // Data rows (Row 5 - 7)
  rows.push([
    cell("Tổng cấp vào hệ thống (ĐH tổng)", sNormal),
    "", "",
    cell(totalSupply, sRightBold),
    cell("100%", sCenter),
    cell(`ĐH1: ${supply1} m³ | ĐH2: ${supply2} m³`, sNormal),
    "", ""
  ]);
  merges.push({ s: { r: 5, c: 0 }, e: { r: 5, c: 2 } });
  merges.push({ s: { r: 5, c: 5 }, e: { r: 5, c: 7 } });

  rows.push([
    cell("Tổng tiêu thụ danh bộ (Thu khách hàng)", sNormal),
    "", "",
    cell(totalConsumption, sRightBold),
    cell(totalSupply > 0 ? `${((totalConsumption / totalSupply) * 100).toFixed(1)}%` : "0%", sCenter),
    cell(`Bộ 1: ${l1Vol} m³ | Bộ 2: ${l2Vol} m³`, sNormal),
    "", ""
  ]);
  merges.push({ s: { r: 6, c: 0 }, e: { r: 6, c: 2 } });
  merges.push({ s: { r: 6, c: 5 }, e: { r: 6, c: 7 } });

  rows.push([
    cell("Hao hụt thất thoát hệ thống", sBold),
    "", "",
    cell(lossVolume, customLossStyle),
    cell(`${lossPercent.toFixed(1)}%`, customLossStyle),
    cell(lossPercent > 10 ? "⚠️ Tỷ lệ thất thoát cao vượt ngưỡng (10%)" : "✅ Tỷ lệ thất thoát hoạt động an toàn", customLossStyle),
    "", ""
  ]);
  merges.push({ s: { r: 7, c: 0 }, e: { r: 7, c: 2 } });
  merges.push({ s: { r: 7, c: 5 }, e: { r: 7, c: 7 } });

  rows.push(["", "", "", "", "", "", "", ""]); // Spacing (Row 8)

  // SECTION II: SỐ LIỆU ĐỒNG HỒ TỔNG (Row 9)
  rows.push([
    cell("  II. SỐ LIỆU ĐỒNG HỒ TỔNG", sSection),
    "", "", "", "", "", "", ""
  ]);
  merges.push({ s: { r: 9, c: 0 }, e: { r: 9, c: 7 } });

  // Meter table headers (Row 10)
  rows.push([
    cell("Đồng hồ tổng", sHeader),
    "", // B merged
    cell("Chỉ số CŨ", sHeader),
    cell("Chỉ số MỚI", sHeader),
    cell("Tổng cấp (m³)", sHeader),
    cell("Mô tả vị trí & Mục đích sử dụng", sHeader),
    "", "" // G, H merged
  ]);
  merges.push({ s: { r: 10, c: 0 }, e: { r: 10, c: 1 } });
  merges.push({ s: { r: 10, c: 5 }, e: { r: 10, c: 7 } });

  // Meter 1 Data (Row 11)
  rows.push([
    cell("ĐỒNG HỒ TỔNG SỐ 1", sBold),
    "", // B merged
    cell(m1Old, sRight),
    cell(m1New, sRightBold),
    cell(supply1, sRightBold),
    cell("Đo lưu lượng cấp khu vực Bộ 01 (Nhánh 1 chính)", sNormal),
    "", "" // G, H merged
  ]);
  merges.push({ s: { r: 11, c: 0 }, e: { r: 11, c: 1 } });
  merges.push({ s: { r: 11, c: 5 }, e: { r: 11, c: 7 } });

  // Meter 2 Data (Row 12)
  rows.push([
    cell("ĐỒNG HỒ TỔNG SỐ 2", sBold),
    "", // B merged
    cell(m2Old, sRight),
    cell(m2New, sRightBold),
    cell(supply2, sRightBold),
    cell("Đo lưu lượng cấp khu vực Bộ 02 (Nhánh 2 phụ)", sNormal),
    "", "" // G, H merged
  ]);
  merges.push({ s: { r: 12, c: 0 }, e: { r: 12, c: 1 } });
  merges.push({ s: { r: 12, c: 5 }, e: { r: 12, c: 7 } });

  rows.push(["", "", "", "", "", "", "", ""]); // Spacing (Row 13)

  // SECTION III: GHI CHÉP CHI TIẾT HẰNG NGÀY (Row 14)
  rows.push([
    cell(`  III. NHẬT KÝ THEO DÕI GHI NƯỚC HẰNG NGÀY (THÁNG ${record.month || ''})`, sSection),
    "", "", "", "", "", "", ""
  ]);
  merges.push({ s: { r: 14, c: 0 }, e: { r: 14, c: 7 } });

  // Table headers for Daily (Row 15) - Compact text
  rows.push([
    cell("NGÀY GHI", sHeader),
    cell("GIỜ GHI", sHeader),
    cell("CHỈ SỐ ĐH1", sHeader),
    cell("CẤP ĐH1", sHeader),
    cell("CHỈ SỐ ĐH2", sHeader),
    cell("CẤP ĐH2", sHeader),
    cell("TỔNG CẤP", sHeader),
    cell("GHI CHÚ / SỰ KIỆN", sHeader)
  ]);

  const baseRowIdx = 16;
  if (filteredReadings.length === 0) {
    rows.push([
      cell("Không có dữ liệu nhật ký ghi nước hằng ngày nào trong kỳ này.", sCenter),
      "", "", "", "", "", "", ""
    ]);
    merges.push({ s: { r: baseRowIdx, c: 0 }, e: { r: baseRowIdx, c: 7 } });
  } else {
    filteredReadings.forEach((r) => {
      const dailyTotal = parseSafe(r.consumption1) + parseSafe(r.consumption2);
      rows.push([
        cell(formatDateDisplay(r.date), sCenter),
        cell(normalizeTime(r.time), sCenter),
        cell(parseSafe(r.master1), sRight),
        cell(parseSafe(r.consumption1), sRight),
        cell(parseSafe(r.master2), sRight),
        cell(parseSafe(r.consumption2), sRight),
        cell(dailyTotal, sRightBold),
        cell(r.notes || "", sNormal)
      ]);
    });
  }

  // Convert to worksheet
  const ws = XLSX.utils.aoa_to_sheet(rows);
  ws['!merges'] = merges;

  // Compact columns to prevent horizontal splitting (fits beautifully on 1 page-width)
  ws['!cols'] = [
    { wch: 12 }, // A
    { wch: 8 },  // B
    { wch: 12 }, // C
    { wch: 11 }, // D
    { wch: 12 }, // E
    { wch: 11 }, // F
    { wch: 12 }, // G
    { wch: 28 }  // H
  ];

  // Dynamic row heights for standard, spacious look
  const rowHeights: { hpt: number }[] = [];
  rowHeights.push({ hpt: 28 }); // Row 0 (Title)
  rowHeights.push({ hpt: 18 }); // Row 1 (Subtitle)
  rowHeights.push({ hpt: 12 }); // Row 2 (Spacing)
  rowHeights.push({ hpt: 22 }); // Row 3 (Section I)
  rowHeights.push({ hpt: 20 }); // Row 4 (Table 1 Header)
  rowHeights.push({ hpt: 18 }); // Row 5 (Table 1 Row 1)
  rowHeights.push({ hpt: 18 }); // Row 6 (Table 1 Row 2)
  rowHeights.push({ hpt: 18 }); // Row 7 (Table 1 Row 3)
  rowHeights.push({ hpt: 12 }); // Row 8 (Spacing)
  rowHeights.push({ hpt: 22 }); // Row 9 (Section II)
  rowHeights.push({ hpt: 20 }); // Row 10 (Table 2 Header)
  rowHeights.push({ hpt: 18 }); // Row 11 (Table 2 Row 1)
  rowHeights.push({ hpt: 18 }); // Row 12 (Table 2 Row 2)
  rowHeights.push({ hpt: 12 }); // Row 13 (Spacing)
  rowHeights.push({ hpt: 22 }); // Row 14 (Section III)
  rowHeights.push({ hpt: 20 }); // Row 15 (Table 3 Header)
  
  if (filteredReadings.length === 0) {
    rowHeights.push({ hpt: 20 });
  } else {
    filteredReadings.forEach(() => {
      rowHeights.push({ hpt: 18 });
    });
  }
  ws['!rows'] = rowHeights;

  // Configure print setup for A4, Landscape orientation, fit-to-page layout
  ws['!pageSetup'] = {
    orientation: 'landscape',
    paperSize: 9, // A4
    fitToWidth: 1,
    fitToHeight: 0,
    fitToPage: true
  };

  ws['!margins'] = {
    left: 0.25,
    right: 0.25,
    top: 0.4,
    bottom: 0.4,
    header: 0.2,
    footer: 0.2
  };

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Báo cáo");
  
  // Format safe file name
  const cleanGhiNgay = String(ghiNgayValue || '').replace(/[\/\s]/g, '_');
  const safeFilename = `${fileName}_Ky_${record.period || '1'}_Ghi_Ngay_${cleanGhiNgay}.xlsx`;
  XLSX.writeFile(wb, safeFilename);
};

// ============================================================================
// VIETCOMBANK EXCEL STATEMENT PARSER & 1-TO-1 RECONCILIATION + PAYER FOOTPRINTS
// ============================================================================

export const normalizeBankPayerText = (val: any): string => {
  return String(val || "")
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
};

const BANK_NOISE_STOPWORDS = new Set([
  "CHUYEN", "KHOAN", "NHANH", "QUA", "ZALO", "TIEN", "NUOC", "TT", "THANH", "TOAN",
  "NHAN", "TU", "TOI", "DEN", "SO", "TAI", "MBVCB", "IBT", "IBFT", "VCB", "VND",
  "TGTT", "PARTNER", "DIRECT", "DEBITS", "MSE", "HKD", "TRAN", "NGOC", "TONG",
  "NGUYEN", "THI", "VAN", "ANH", "MINH", "HONG", "HOA", "HOANG", "LE", "PHAM",
  "HUYNH", "VO", "DANG", "BUI", "DO", "HO", "NGO", "DUONG", "LY", "PHAN", "VU"
]);

const COMMON_VN_SURNAMES_AND_MIDDLE = new Set([
  "NGUYEN", "TRAN", "LE", "PHAM", "HOANG", "HUYNH", "PHAN", "VU", "VO",
  "DANG", "BUI", "DO", "HO", "NGO", "DUONG", "LY", "DINH", "TRINH", "TRUONG",
  "THI", "VAN"
]);

const stripReceiverBoilerplate = (upperText: string): string => {
  return String(upperText || "")
    .replace(/\bTOI\s+1066386342\b/g, " ")
    .replace(/\b1066386342\b/g, " ")
    .replace(/\b9942444224\b/g, " ")
    .replace(/\bHKD\s+TRAN\s+NGOC\s+TONG\b/g, " ")
    .replace(/\bTRAN\s+NGOC\s+TONG\b/g, " ")
    .replace(/\bCS\s+CAP\s+NUOC\s+SINH\s+HOAT?(?:\s+TAP\s+TRUNG)?\b/g, " ")
    .replace(/\bCAP\s+NUOC\s+SINH\s+HOAT?(?:\s+TAP\s+TRUNG)?\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
};

const cleanExtractedPayer = (raw: string): string => {
  let s = normalizeBankPayerText(stripReceiverBoilerplate(
    String(raw || "")
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/g, "d")
      .replace(/Đ/g, "D")
      .toUpperCase()
      .replace(/#\s*SP\s*#.*$/g, " ")
      .replace(/\bATNR\w*\b/g, " ")
      .replace(/\b\d{10,}\b/g, " ")
  ));
  s = s
    .replace(/\bFT\d+\b/g, " ")
    .replace(/\bMBVCB\b/g, " ")
    .replace(/\bVIETCOMBANK\b/g, " ")
    .replace(/\bVCB\b/g, " ")
    .replace(/\bPARTNER DIRECT DEBITS VCB MSE\b/g, " ")
    .replace(/\bCHUYEN KHOAN NHANH QUA ZALO\b/g, " ")
    .replace(/\bCHUYEN KHOAN NHAN\b/g, " ")
    .replace(/\bCHUYEN KHOAN\b/g, " ")
    .replace(/\bCHUYEN TIEN\b/g, " ")
    .replace(/\bTHANH TOAN\b/g, " ")
    .replace(/\bTIEN NUOC\b/g, " ")
    .replace(/\bTT NUOC\b/g, " ")
    .replace(/\bTTNUOC\b/g, " ")
    .replace(/\bMA KH\b/g, " ")
    .replace(/\bMAKH\b/g, " ")
    .replace(/\bNUOC\b/g, " ")
    .replace(/\bVND TGTT\b/g, " ")
    .replace(/\bIBFT\b/g, " ")
    .replace(/\bSP\b/g, " ")
    .replace(/\b(?:THANG|KY|NAM)\s*\d{1,2}(?:\s+\d{2,4})?\b/g, " ")
    .replace(/\bT\d{1,2}(?:\s+\d{1,4})*\b/g, " ")
    .replace(/\b\d+\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (s.length < 3) return "";
  return s.slice(0, 48).trim();
};

export const formatShortBankDetail = (detail: string): string => {
  let s = String(detail || '').replace(/\s+/g, ' ').trim();
  if (!s) return '';
  s = s
    .replace(/^MBVCB\.\d+\./i, '')
    .replace(/^PARTNER\.DIRECT_DEBITS_VCB\.MSE\.[0-9.-]+/i, '')
    .replace(/^Vietcombank\s*:\s*\d+\s*:\s*/i, '')
    .replace(/#SP#.*$/i, '')
    .replace(/\s*toi\s+1066386342.*$/i, '')
    .replace(/\s*HKD\s+TRAN\s+NGOC\s+TONG.*$/i, '')
    .replace(/\.FT\d+.*$/i, '')
    .replace(/\s*CT\s+tu\s+\d+\s+/i, ' · Từ: ')
    .replace(/\s*chuyen\s+khoan\s+nhanh\s+qua\s+Zalo\.?/i, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return s || String(detail || '').trim();
};

export const isSameAsCustomerName = (payerText: string, customerName: string): boolean => {
  const normP = normalizeBankPayerText(payerText).trim();
  const rawCust = String(customerName || '').trim();
  if (!normP || !rawCust) return false;

  const wholeCust = normalizeBankPayerText(rawCust).replace(/\s+\d{1,2}$/, '').trim();
  if (normP === wholeCust) return true;

  const firstSeg = normalizeBankPayerText(rawCust.split(/[_()\/\-]+/)[0] || '').replace(/\s+\d{1,2}$/, '').trim();
  if (firstSeg && firstSeg.length >= 4 && normP === firstSeg) return true;

  return false;
};

const getPhoneLast9List = (rawPhone: any): string[] => {
  const digits = String(rawPhone || "").replace(/\D/g, "");
  if (digits.length < 9) return [];
  return [digits.slice(-9)];
};

const parseVcbMoney = (val: any): number => {
  if (val === undefined || val === null || val === '') return 0;
  if (typeof val === 'number') return isNaN(val) ? 0 : Math.round(val);
  let str = String(val).trim();
  if (!str) return 0;
  // Bỏ phần thập phân .00 hoặc ,00 (VCB xuất raw:false hay có dạng 90,000.00 hoặc 90.000,00)
  str = str.replace(/[.,]00$/, '');
  const clean = str.replace(/[.,\s]/g, '').replace(/[^0-9-]/g, '');
  return parseInt(clean, 10) || 0;
};

export const extractBankTxMeta = (detail: string, validMaKhsSet?: Set<string>) => {
  const raw = String(detail || "").trim();
  const upperWithAccentsStripped = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toUpperCase();

  const upperClean = stripReceiverBoilerplate(upperWithAccentsStripped);

  let payerCandidate = "";

  // Mẫu 1 (MBVCB / VCB): "...CT tu 0741000630804 NGUYEN HOANG OANH toi 1066386342..."
  const ctMatch = upperWithAccentsStripped.match(/CT\s+TU\s+\d+\s+([A-Z\s]{3,}?)(?:\s+TOI\s+\d+|$)/);
  if (ctMatch && ctMatch[1]) {
    payerCandidate = cleanExtractedPayer(ctMatch[1]);
  }

  // Mẫu 1B (VCB SmartPay / Napas): "Vietcombank:1066386342:tien nuoc 1586 nguyen thi ngoc hanh#SP#..."
  if (!payerCandidate) {
    const vcbColonMatch = upperWithAccentsStripped.match(/VIETCOMBANK\s*:\s*\d+\s*:\s*([^#]+)/);
    if (vcbColonMatch && vcbColonMatch[1]) {
      payerCandidate = cleanExtractedPayer(vcbColonMatch[1]);
    }
  }

  // Mẫu 2 (Zalo / NAPAS IBT / SGTT): "...Zalo.20261025.100910.0909244170.NGUYEN NGOC TU.970431"
  if (!payerCandidate) {
    const zaloNameMatch = upperWithAccentsStripped.match(/\.\d{8}\.\d{6}\.\d{6,}\.([A-Z][A-Z\s]{2,}?)(?:\.\d{4,}|$)/);
    if (zaloNameMatch && zaloNameMatch[1]) {
      payerCandidate = cleanExtractedPayer(zaloNameMatch[1]);
    }
  }

  // Mẫu 3: "...VND-TGTT-LE THI HONG" hoặc "...TT NUOC 1710 PHUONG VAN TAM"
  if (!payerCandidate) {
    const tgttMatch = upperClean.match(/VND-TGTT-([A-Z0-9\s]{3,})$/);
    if (tgttMatch && tgttMatch[1]) {
      payerCandidate = cleanExtractedPayer(tgttMatch[1]);
    }
  }

  if (!payerCandidate) {
    const ttMatch = upperClean.match(/(?:TT\s*NUOC|TTNUOC|TIEN\s*NUOC|NUOC)\s*\d{1,5}\s*[-_.\s]+([A-Z\s]{3,}?)(?:\.FT\d+|\s+FT\d+|#SP#|\.\d{6,}|$)/);
    if (ttMatch && ttMatch[1]) {
      payerCandidate = cleanExtractedPayer(ttMatch[1]);
    }
  }

  // Mẫu 4 (Fallback): Lấy nội dung đầu sau mã giao dịch VCB (cắt bỏ #SP# và đuôi FT...)
  if (!payerCandidate) {
    const afterPrefix = upperClean
      .replace(/^(?:MBVCB\.\d+\.|PARTNER\.DIRECT_DEBITS_VCB\.MSE\.[0-9.-]+|VIETCOMBANK\s*:\s*\d+\s*:\s*|\d{4}[A-Z0-9]{6,}\.)/, "")
      .split(/\bFT\d+|#SP#|\.\d{8}\.|\bCT\s+TU\b/)[0];
    payerCandidate = cleanExtractedPayer(afterPrefix);
  }

  // Trích xuất SĐT 9-10 số
  const phoneSet = new Set<string>();
  const phoneMatches = upperClean.matchAll(/(?:^|[^0-9])((?:84|0)[35789]\d{8})(?=[^0-9]|$)/g);
  for (const pm of phoneMatches) {
    if (pm[1]) phoneSet.add(pm[1].slice(-9));
  }

  // Trích xuất Mã KH chuẩn
  const maKHSet = new Set<string>();
  const addIfValidMaKH = (rawNum: string, isExplicit: boolean) => {
    const clean = String(rawNum || "").replace(/\u200B/g, "").trim();
    if (!clean) return;
    if (validMaKhsSet && validMaKhsSet.size > 0) {
      if (validMaKhsSet.has(clean)) {
        maKHSet.add(clean);
      } else {
        const unpadded = String(parseInt(clean, 10));
        if (validMaKhsSet.has(unpadded)) maKHSet.add(unpadded);
      }
    } else if (isExplicit ? clean.length >= 2 && clean.length <= 5 : clean.length >= 3 && clean.length <= 5) {
      maKHSet.add(clean);
    }
  };

  // Ưu tiên 1: Có tiền tố rõ ràng (kể cả dính liền như TTNUOC1710PHUONG hoặc TT NUOC 1710_PHUONG)
  const explicitMatches = upperClean.matchAll(/(?:MA\s*KH|MAKH|KHACH\s*HANG|KH|TT\s*NUOC|TTNUOC|TIEN\s*NUOC|NUOC)\s*[:._\-\s]*(\d{1,5})(?=\D|$)/g);
  for (const m of explicitMatches) {
    if (m[1]) addIfValidMaKH(m[1], true);
  }

  // Ưu tiên 2: Quét các số độc lập sau khi loại bỏ ngày/giờ/SĐT/mã giao dịch ngân hàng
  const strippedForCodes = upperClean
    .replace(/\bFT\d+\b/g, " ")
    .replace(/\bMBVCB\.\d+\b/g, " ")
    .replace(/\b\d{4}[A-Z][A-Z0-9]{5,}\b/g, " ")
    .replace(/\b\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}\b/g, " ")
    .replace(/\b(?:T|THANG|KY|NAM)\s*\d{0,2}\s*[\/.\s-]?\s*202\d\b/g, " ")
    .replace(/\b\d{1,2}[\/.\-]202\d\b/g, " ")
    .replace(/\b\d{1,2}[\/-]\d{1,2}\b/g, " ")
    .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, " ")
    .replace(/(?:^|[^0-9])(?:84|0)[35789]\d{8}(?=[^0-9]|$)/g, " ")
    .replace(/\b20\d{6}\b/g, " ")
    .replace(/\b\d{6,}\b/g, " ")
    .replace(/\b202\d\b/g, " ");

  // Tách các ký tự nối như '_', '.', '-', '/' thành khoảng trắng để bắt chuẩn 1710_PHUONG
  const spaceSeparated = strippedForCodes.replace(/[_.,\-\/:;()]+/g, " ");
  const tokenNumbers = spaceSeparated.match(/\b\d{2,5}\b/g) || [];
  tokenNumbers.forEach(num => addIfValidMaKH(num, false));

  // Bắt trường hợp viết dính chữ cái ngay sau mã KH (VD: "1710PHUONG VAN TAM")
  const attachedMatches = spaceSeparated.matchAll(/(?:^|\s)(\d{3,5})(?=[A-Z]{2,})/g);
  for (const am of attachedMatches) {
    if (am[1]) addIfValidMaKH(am[1], false);
  }

  return {
    extractedPayer: payerCandidate,
    extractedMaKHs: Array.from(maKHSet),
    extractedPhones: Array.from(phoneSet)
  };
};

const parseVcbDateCell = (val: any): { dateStr: string; dateISO: string } | null => {
  if (val === undefined || val === null || val === '') return null;

  if (typeof val === 'number' && val > 30000 && val < 90000) {
    const utcDays = Math.floor(val - 25569);
    const d = new Date(utcDays * 86400 * 1000);
    if (!isNaN(d.getTime())) {
      const dd = String(d.getUTCDate()).padStart(2, '0');
      const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
      const yyyy = d.getUTCFullYear();
      return { dateStr: `${dd}/${mm}/${yyyy}`, dateISO: `${yyyy}-${mm}-${dd}` };
    }
  }

  const str = String(val).trim();
  const dmy = str.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (dmy) {
    const dd = dmy[1].padStart(2, '0');
    const mm = dmy[2].padStart(2, '0');
    const yyyy = dmy[3];
    return { dateStr: `${dd}/${mm}/${yyyy}`, dateISO: `${yyyy}-${mm}-${dd}` };
  }
  const ymd = str.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (ymd) {
    const yyyy = ymd[1];
    const mm = ymd[2].padStart(2, '0');
    const dd = ymd[3].padStart(2, '0');
    return { dateStr: `${dd}/${mm}/${yyyy}`, dateISO: `${yyyy}-${mm}-${dd}` };
  }
  return null;
};

export const parseVietcombankStatement = async (
  file: File,
  validMaKhsSet?: Set<string>
): Promise<BankStatementParseResult> => {
  const XLSX = await getXLSX();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = new Uint8Array(e.target?.result as ArrayBuffer);
        const workbook = XLSX.read(data, { type: 'array' });
        const ws = workbook.Sheets[workbook.SheetNames[0]];
        const rows: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false });

        let accountNo = '';
        let headerRowIdx = -1;
        let colMap = {
          tnxDateDoc: 1,
          effectiveDate: 2,
          debit: 3,
          credit: 4,
          balance: 5,
          detail: 6
        };

        for (let r = 0; r < Math.min(40, rows.length); r++) {
          const row = rows[r] || [];
          const rowText = row.map(c => normalizeBankPayerText(c)).join(' | ');
          if (!accountNo && rowText.includes('SO TAI KHOAN')) {
            const accMatch = row.map(c => String(c || '')).join(' ').match(/\b\d{8,14}\b/);
            if (accMatch) accountNo = accMatch[0];
          }
          const hasCredit = row.some(c => {
            const t = normalizeBankPayerText(c);
            return t.includes('GHI CO') || t.includes('CREDIT');
          });
          const hasDetail = row.some(c => {
            const t = normalizeBankPayerText(c);
            return t.includes('NOI DUNG') || t.includes('TRANSACTIONS IN DETAIL');
          });
          if (hasCredit && hasDetail) {
            headerRowIdx = r;
            row.forEach((cell, idx) => {
              const t = normalizeBankPayerText(cell);
              if (t.includes('TNX DATE') || t.includes('SO CT') || t.includes('DOC NO')) colMap.tnxDateDoc = idx;
              else if (t.includes('HIEU LUC') || t.includes('EFFECTIVE')) colMap.effectiveDate = idx;
              else if (t.includes('GHI NO') || t.includes('DEBIT')) colMap.debit = idx;
              else if (t.includes('GHI CO') || t.includes('CREDIT')) colMap.credit = idx;
              else if (t.includes('SO DU') || t.includes('BALANCE')) colMap.balance = idx;
              else if (t.includes('NOI DUNG') || t.includes('DETAIL')) colMap.detail = idx;
            });
            break;
          }
        }

        const startIdx = headerRowIdx !== -1 ? headerRowIdx + 1 : 14;
        const transactions: BankStatementTx[] = [];
        let totalRowsScanned = 0;
        let ignoredNonCreditOrInterest = 0;
        let minDateISO = '';
        let maxDateISO = '';

        for (let r = startIdx; r < rows.length; r++) {
          const row = rows[r];
          if (!row || row.every(c => String(c || '').trim() === '')) continue;

          const parsedDate =
            parseVcbDateCell(row[colMap.effectiveDate]) ||
            parseVcbDateCell(row[colMap.tnxDateDoc]);

          if (!parsedDate) continue;

          totalRowsScanned++;
          const detail = String(row[colMap.detail] || '').replace(/\s+/g, ' ').trim();
          const detailNorm = normalizeBankPayerText(detail);
          const credit = parseVcbMoney(row[colMap.credit]);
          const balanceAfter = parseVcbMoney(row[colMap.balance]);

          // Lọc bỏ ghi nợ, dòng 0đ, hoặc lãi ngân hàng / phí
          if (
            credit <= 0 ||
            detailNorm.includes('INTEREST PAYMENT') ||
            detailNorm.includes('TRA LAI TIEN GUI') ||
            detailNorm.startsWith('TONG CONG')
          ) {
            ignoredNonCreditOrInterest++;
            continue;
          }

          // Trích Số CT / Doc No từ cột B (VD: "25/10/2026 / 5239 - 52905")
          const rawTnxCell = String(row[colMap.tnxDateDoc] || '').replace(/\s+/g, ' ').trim();
          let docNo = '';
          const slashParts = rawTnxCell.split('/');
          if (slashParts.length >= 4) {
            docNo = slashParts.slice(3).join('/').trim();
          } else {
            const docFallback = detail.match(/^([A-Z0-9.]{6,22})/);
            docNo = docFallback ? docFallback[1] : `ROW${r + 1}`;
          }
          const cleanDocKey = docNo.replace(/\s+/g, '');
          const txKey = `${parsedDate.dateISO}|${cleanDocKey}|${credit}|${balanceAfter}`;

          const { extractedPayer, extractedMaKHs, extractedPhones } = extractBankTxMeta(detail, validMaKhsSet);

          if (!minDateISO || parsedDate.dateISO < minDateISO) minDateISO = parsedDate.dateISO;
          if (!maxDateISO || parsedDate.dateISO > maxDateISO) maxDateISO = parsedDate.dateISO;

          transactions.push({
            txKey,
            rowIndex: r + 1,
            dateStr: parsedDate.dateStr,
            dateISO: parsedDate.dateISO,
            docNo: docNo || `Dòng ${r + 1}`,
            credit,
            balanceAfter,
            detail,
            extractedPayer,
            extractedMaKHs,
            extractedPhones
          });
        }

        // Sắp xếp mới nhất lên đầu
        transactions.sort((a, b) => b.dateISO.localeCompare(a.dateISO) || b.rowIndex - a.rowIndex);

        resolve({
          transactions,
          totalRowsScanned,
          ignoredNonCreditOrInterest,
          minDateISO,
          maxDateISO,
          accountNo
        });
      } catch (err) {
        reject(err);
      }
    };
    reader.onerror = (err) => reject(err);
    reader.readAsArrayBuffer(file);
  });
};

const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const scoreSingleNameSegment = (
  txDetailNorm: string,
  txPayerNorm: string,
  segmentNorm: string,
  isPrimaryFullName: boolean
): number => {
  if (!segmentNorm || segmentNorm.length < 4 || /^\d+$/.test(segmentNorm)) return 0;

  const partTokens = segmentNorm.split(' ').filter(w => w.length >= 2 && !/^\d+$/.test(w));
  if (partTokens.length === 0) return 0;

  if (partTokens.length === 1) {
    if (COMMON_VN_SURNAMES_AND_MIDDLE.has(partTokens[0]) || BANK_NOISE_STOPWORDS.has(partTokens[0])) return 0;
    if (txPayerNorm && txPayerNorm === partTokens[0] && partTokens[0].length >= 5) return 45;
    return 0;
  }

  const normalizedPartStr = partTokens.join(' ');
  const distinctTokens = partTokens.filter(w => !COMMON_VN_SURNAMES_AND_MIDDLE.has(w));
  if (distinctTokens.length === 0) return 0;

  // Khớp chính xác hoàn toàn tên người chuyển khoản (không cắt chữ, không ghép lộn người khác tên đệm)
  if (txPayerNorm && txPayerNorm === normalizedPartStr) {
    return 65;
  }

  // Khớp nguyên cụm tên liền mạch có ranh giới từ đầy đủ (VD: "NHO" KHÔNG khớp "NHON", "TRAN THI YEN" KHÔNG khớp "TRAN THI KIM YEN")
  const exactPhraseRegex = new RegExp(`(?:^|\\s)${escapeRegExp(normalizedPartStr)}(?:$|\\s)`);

  // Với tên đầy đủ (3+ từ hoặc >= 2 từ khác họ phổ biến), kiểm tra xuất hiện nguyên cụm có ranh giới từ trong Người CK hoặc Nội dung CK
  const isDistinctEnough = partTokens.length >= 3 || distinctTokens.length >= 2;
  if (txPayerNorm && exactPhraseRegex.test(txPayerNorm)) {
    if (isPrimaryFullName && (isDistinctEnough || txPayerNorm.split(' ').length === partTokens.length)) {
      return 58;
    }
    if (!isPrimaryFullName && distinctTokens.length >= 2) {
      return 52;
    }
  }

  if (isPrimaryFullName && isDistinctEnough && exactPhraseRegex.test(txDetailNorm)) {
    return 52;
  }

  return 0;
};

const scoreTextSimilarity = (txDetailNorm: string, txPayerNorm: string, targetText: string): number => {
  const raw = String(targetText || '').trim();
  if (!raw) return 0;

  // Tách cả tên chính lẫn biệt danh trong ngoặc hoặc sau dấu gạch/gạch dưới (VD: "NGUYỄN QUÍ MẠNH_XUÂN", "TRẦN DƯƠNG 4")
  const wholeNorm = normalizeBankPayerText(raw).replace(/\s+\d{1,2}$/, '').trim();
  const splitSegments = raw
    .split(/[_()\/\-]+/)
    .map(s => normalizeBankPayerText(s).replace(/\s+\d{1,2}$/, '').trim())
    .filter(s => s.length >= 4 && !/^\d+$/.test(s));

  let best = 0;
  if (wholeNorm) {
    best = scoreSingleNameSegment(txDetailNorm, txPayerNorm, wholeNorm, true);
  }
  splitSegments.forEach((seg, idx) => {
    if (seg === wholeNorm) return;
    // Đoạn đầu trước dấu ngoặc / gạch dưới (VD: "TRẦN THỊ YẾN" trước "_CÔ CAM") cũng là tên chính
    const sc = scoreSingleNameSegment(txDetailNorm, txPayerNorm, seg, idx === 0);
    if (sc > best) best = sc;
  });
  return best;
};

const matchesSavedFootprint = (
  txDetailNorm: string,
  txPayerNorm: string,
  txPhones: string[],
  footprint: string
): boolean => {
  const fpPhones = getPhoneLast9List(footprint);
  if (fpPhones.length > 0 && txPhones.some(tp => fpPhones.includes(tp))) {
    return true;
  }

  const normFp = normalizeBankPayerText(footprint);
  if (!normFp || /^\d+$/.test(normFp)) return false;

  if (txPayerNorm && txPayerNorm === normFp && normFp.length >= 3) {
    return true;
  }

  if (normFp.length < 4) return false;
  if (COMMON_VN_SURNAMES_AND_MIDDLE.has(normFp) || BANK_NOISE_STOPWORDS.has(normFp)) return false;

  const boundaryRegex = new RegExp(`(?:^|\\s)${escapeRegExp(normFp)}(?:$|\\s)`);
  if (boundaryRegex.test(txDetailNorm) || (txPayerNorm && boundaryRegex.test(txPayerNorm))) {
    return true;
  }

  if (normFp.length >= 6 && (txDetailNorm.includes(normFp) || (txPayerNorm && txPayerNorm.includes(normFp)))) {
    return true;
  }

  return false;
};

export const reconcileBankTransactions = (
  transactions: BankStatementTx[],
  customers: Customer[],
  _groups: WaterGroup[],
  options: {
    dateFrom?: string;
    dateTo?: string;
    reconciledKeys?: string[];
    hidePreviouslyReconciled?: boolean;
  }
): {
  items: BankReconcileItem[];
  filteredOutByDateCount: number;
  previouslyReconciledCount: number;
} => {
  const reconciledSet = new Set(options.reconciledKeys || []);
  const dateFiltered: BankStatementTx[] = [];
  let filteredOutByDateCount = 0;

  transactions.forEach(tx => {
    if (options.dateFrom && tx.dateISO < options.dateFrom) {
      filteredOutByDateCount++;
      return;
    }
    if (options.dateTo && tx.dateISO > options.dateTo) {
      filteredOutByDateCount++;
      return;
    }
    dateFiltered.push(tx);
  });

  // Chỉ mục SĐT chuẩn 9 số cuối cho từng khách hàng (KHÔNG quét Nhóm vì Nhóm thu TK riêng)
  const custPhoneMap = new Map<string, string[]>();
  customers.forEach(c => {
    const phones = new Set<string>([
      ...getPhoneLast9List(c.phoneTenant),
      ...getPhoneLast9List(c.phoneLandlord),
      ...getPhoneLast9List(c.phone)
    ]);
    if (phones.size > 0) custPhoneMap.set(c.id, Array.from(phones));
  });

  const items: BankReconcileItem[] = [];
  let previouslyReconciledCount = 0;

  const activeTxs: BankStatementTx[] = [];
  dateFiltered.forEach(tx => {
    if (reconciledSet.has(tx.txKey)) {
      previouslyReconciledCount++;
      if (!options.hidePreviouslyReconciled) {
        items.push({
          tx,
          category: 'previously_reconciled',
          candidates: []
        });
      }
    } else {
      activeTxs.push(tx);
    }
  });

  // Xử lý từng giao dịch theo quy tắc CHUẨN ĐƠN GIẢN:
  // Chỉ xét khớp CHUẨN (Mã KH / Dấu chân / SĐT / Trùng họ tên). Không đoán mò theo số tiền!
  // 1. Nếu khớp CHUẨN & App ĐÃ GHI CÓ (balance <= 0) -> BỎ QUA (matched_paid)
  // 2. Nếu khớp CHUẨN & App CHƯA GHI CÓ (balance > 0) -> BÁO NGAY (high_confidence)
  // 3. Nếu không khớp CHUẨN -> BỎ QUA (unmatched)
  activeTxs.forEach(tx => {
    const cleanDetailNorm = normalizeBankPayerText(stripReceiverBoilerplate(
      String(tx.detail || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D')
        .toUpperCase()
    ));
    const txPayerNorm = normalizeBankPayerText(tx.extractedPayer);
    const txPhones = tx.extractedPhones || [];
    const txDateMs = new Date(`${tx.dateISO}T12:00:00`).getTime();

    const matched: BankReconcileCandidate[] = [];

    for (const c of customers) {
      const cleanMaKH = String(c.maKH || '').replace(/\u200B/g, '').trim();
      const reasons: string[] = [];
      const matchKinds: ('maKH' | 'footprint' | 'phone' | 'name')[] = [];
      let score = 0;

      // 1. Đúng Mã KH trong nội dung CK
      const hasMaKH = Boolean(cleanMaKH && tx.extractedMaKHs.includes(cleanMaKH));
      if (hasMaKH) {
        score += 200;
        reasons.push(`Có Mã KH ${cleanMaKH}`);
        matchKinds.push('maKH');
      }

      // 2. Khớp Dấu chân đã lưu
      const matchedFootprint = (c.payerFootprints || []).find(fp =>
        matchesSavedFootprint(cleanDetailNorm, txPayerNorm, txPhones, fp)
      );
      if (matchedFootprint) {
        score += 160;
        reasons.push(`Dấu chân: ${matchedFootprint}`);
        matchKinds.push('footprint');
      }

      // 3. Khớp SĐT
      const cPhones = custPhoneMap.get(c.id) || [];
      const matchedPhone = txPhones.find(tp => cPhones.includes(tp));
      if (matchedPhone) {
        score += 140;
        reasons.push('Khớp SĐT');
        matchKinds.push('phone');
      }

      // 4. Trùng Họ Tên KH (đã loại bỏ tên chủ TK nhận HKD TRAN NGOC TONG)
      const nameSim = scoreTextSimilarity(cleanDetailNorm, txPayerNorm, c.name);
      if (nameSim >= 38) {
        score += nameSim + 20;
        reasons.push('Trùng tên KH');
        matchKinds.push('name');
      }

      // Không có yếu tố CHUẨN -> bỏ qua khách hàng này
      if (matchKinds.length === 0) continue;

      const isUnpaidOnApp = c.balance > 0;
      if (isUnpaidOnApp) {
        if (Math.round(c.balance) === tx.credit) {
          score += 70;
          reasons.push(`Đúng số nợ ${formatCurrency(c.balance)}`);
        }
      } else {
        const expectedTotal = Math.round(c.amount + c.oldDebt);
        const amountMatched = (c.paid > 0 && Math.round(c.paid) === tx.credit) || (expectedTotal > 0 && expectedTotal === tx.credit);
        if (amountMatched) {
          score += 70;
          reasons.push(`Đã thu đúng ${formatCurrency(c.paid || expectedTotal)}`);
        }
        if (c.updatedAt && c.updatedAt > 0 && !isNaN(txDateMs)) {
          const daysDiff = Math.abs(c.updatedAt - txDateMs) / (1000 * 60 * 60 * 24);
          if (daysDiff <= 4 && amountMatched) {
            score += 30;
            reasons.push(daysDiff < 1.2 ? 'Thu cùng ngày trên App' : `Thu cách ${Math.round(daysDiff)} ngày`);
          }
        }
      }

      matched.push({
        type: 'customer',
        id: c.id,
        maKH: cleanMaKH,
        listType: c.listType,
        name: c.name,
        address: c.address,
        balance: c.balance,
        paid: c.paid,
        amount: c.amount,
        score,
        reasons,
        matchKinds,
        footprints: c.payerFootprints
      });
    }

    if (matched.length === 0) {
      items.push({
        tx,
        category: 'unmatched',
        candidates: []
      });
      return;
    }

    matched.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      // Nếu bằng điểm tuyệt đối, ưu tiên kiểm tra hộ chưa ghi Có để không bỏ sót tiền
      if (a.balance > 0 && b.balance <= 0) return -1;
      if (b.balance > 0 && a.balance <= 0) return 1;
      return 0;
    });

    const best = matched[0];
    if (best.balance <= 0) {
      // QUY TẮC 1: App ĐÃ GHI CÓ rồi -> Tự động xếp vào Đã có App (Bỏ qua)
      items.push({
        tx,
        category: 'matched_paid',
        paidMatchConfidence: 'identity',
        candidates: [],
        matchedPaidCandidate: best
      });
    } else {
      // QUY TẮC 2: Trên App CHƯA GHI CÓ -> BÁO NGAY!
      const unpaidCandidates = matched.filter(m => m.balance > 0).slice(0, 5);
      items.push({
        tx,
        category: 'high_confidence',
        candidates: unpaidCandidates
      });
    }
  });

  return {
    items,
    filteredOutByDateCount,
    previouslyReconciledCount
  };
};

// =========================================================================
// CACHE SỐ m³ THÁNG TRƯỚC CHO TOÀN BỘ 1.800 KH (HIỂN THỊ TỨC THÌ TRÊN DETAILVIEW)
// =========================================================================

export interface PrevMonthCacheEntry {
  found: boolean;
  consumption: number;
  periodLabel: string;
  fetchedAt: number;
}

export interface PrevMonthBulkPayload {
  list1Period?: string;
  list2Period?: string;
  map?: Record<string, number>;
}

export interface PrevMonthBulkMeta {
  syncedAt: number;
  count: number;
  list1Period: string;
  list2Period: string;
}

export const PREV_MONTH_CACHE_KEY = 'water_prev_month_cache_v1';
export const PREV_MONTH_BULK_META_KEY = 'water_prev_month_bulk_meta_v1';
export const PREV_MONTH_UPDATED_EVENT = 'water_prev_volumes_updated';
export const PREV_MONTH_FOUND_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 ngày (luôn có sẵn khi đi ghi nước offline)
export const PREV_MONTH_MISS_TTL_MS = 12 * 60 * 60 * 1000;       // 12 giờ cho mã chưa có lịch sử

const emitPrevMonthUpdated = () => {
  try {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new CustomEvent(PREV_MONTH_UPDATED_EVENT));
    }
  } catch {
    // ignore in non-browser environments
  }
};

export const readPrevMonthCache = (): Record<string, PrevMonthCacheEntry> => {
  try {
    const raw = localStorage.getItem(PREV_MONTH_CACHE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
};

export const writePrevMonthCacheEntry = (key: string, entry: PrevMonthCacheEntry) => {
  try {
    const map = readPrevMonthCache();
    map[key] = entry;
    localStorage.setItem(PREV_MONTH_CACHE_KEY, JSON.stringify(map));
    emitPrevMonthUpdated();
  } catch {
    // ignore storage errors
  }
};

export const readPrevMonthBulkMeta = (): PrevMonthBulkMeta | null => {
  try {
    const raw = localStorage.getItem(PREV_MONTH_BULK_META_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const saveBulkPrevVolumes = (payload: PrevMonthBulkPayload | null | undefined): number => {
  if (!payload || !payload.map || typeof payload.map !== 'object') return 0;
  try {
    const existing = readPrevMonthCache();
    const now = Date.now();
    const list1Period = String(payload.list1Period || '').trim();
    const list2Period = String(payload.list2Period || '').trim();
    let count = 0;

    Object.entries(payload.map).forEach(([rawKey, rawVal]) => {
      const colonIdx = rawKey.indexOf(':');
      if (colonIdx === -1) return;
      const listType = rawKey.slice(0, colonIdx);
      const cleanMaKH = rawKey.slice(colonIdx + 1).replace(/\u200B/g, '').replace(/^'/, '').trim();
      if (!cleanMaKH || (listType !== 'list1' && listType !== 'list2')) return;
      const consumption = Number(rawVal);
      if (Number.isNaN(consumption)) return;
      const key = `${listType}:${cleanMaKH}`;
      existing[key] = {
        found: true,
        consumption,
        periodLabel: listType === 'list2' ? list2Period : list1Period,
        fetchedAt: now
      };
      count++;
    });

    if (count > 0) {
      localStorage.setItem(PREV_MONTH_CACHE_KEY, JSON.stringify(existing));
      const meta: PrevMonthBulkMeta = {
        syncedAt: now,
        count,
        list1Period,
        list2Period
      };
      localStorage.setItem(PREV_MONTH_BULK_META_KEY, JSON.stringify(meta));
      emitPrevMonthUpdated();
    }
    return count;
  } catch {
    return 0;
  }
};

export const formatPrevMonthBadgeLabel = (entry: PrevMonthCacheEntry): string => {
  if (!entry.found) return 'T.trước: --';
  const rawLabel = String(entry.periodLabel || '').trim();
  const shortMonth = rawLabel.match(/^(\d{1,2})(?:\/\d{2,4})?$/);
  const prefix = shortMonth ? `T${shortMonth[1]}` : 'T.trước';
  return `${prefix}: ${entry.consumption} m³`;
};
