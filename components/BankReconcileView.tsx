import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  FileSpreadsheet,
  Landmark,
  CheckCheck,
  Search,
  Footprints,
  Calendar,
  EyeOff,
  Eye,
  X,
  CloudUpload,
  AlertTriangle,
  Sparkles,
  Ban,
  Plus
} from 'lucide-react';
import {
  BankReconcileCandidate,
  BankStatementParseResult,
  Customer,
  SystemConfig,
  WaterGroup
} from '../types';
import {
  formatCurrency,
  normalizeBankPayerText,
  parseVietcombankStatement,
  reconcileBankTransactions
} from '../utils';

interface BankReconcileViewProps {
  customers: Customer[];
  groups: WaterGroup[];
  config: SystemConfig;
  onBack: () => void;
  onApproveCustomerPayment: (
    customerId: string,
    paidAmount: number,
    footprintToAdd: string,
    txKey: string,
    txDateISO: string
  ) => void;
  onApproveGroupPayment: (
    groupId: string,
    txKey: string,
    txDateISO: string
  ) => void;
  onSkipTransaction: (txKey: string, txDateISO: string) => void;
  onConfirmBatchChecked: (txKeys: string[], latestDateISO: string) => void;
  onBackupCloud: () => void;
  showToast: (msg: string) => void;
}

const shiftIsoDays = (isoDate: string, deltaDays: number): string => {
  if (!isoDate) return '';
  const d = new Date(`${isoDate}T12:00:00`);
  if (isNaN(d.getTime())) return isoDate;
  d.setDate(d.getDate() + deltaDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

type SimpleTab = 'high_confidence' | 'matched_paid' | 'unmatched';
type KindFilter = 'all' | 'maKH' | 'footprint' | 'name_phone';

export const BankReconcileView: React.FC<BankReconcileViewProps> = ({
  customers,
  groups,
  config,
  onBack,
  onApproveCustomerPayment,
  onSkipTransaction,
  onConfirmBatchChecked,
  onBackupCloud,
  showToast
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [parseResult, setParseResult] = useState<BankStatementParseResult | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);

  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [hidePreviouslyReconciled, setHidePreviouslyReconciled] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<SimpleTab>('high_confidence');
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [searchTxText, setSearchTxText] = useState<string>('');

  const [manualSearchByTx, setManualSearchByTx] = useState<Record<string, string>>({});
  const [expandedDetailKeys, setExpandedDetailKeys] = useState<Set<string>>(new Set());
  const [footprintInputs, setFootprintInputs] = useState<Record<string, string>>({});

  const validMaKhsSet = useMemo(() => {
    return new Set(
      customers
        .map(c => String(c.maKH || '').replace(/\u200B/g, '').trim())
        .filter(Boolean)
    );
  }, [customers]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsLoading(true);
    try {
      const parsed = await parseVietcombankStatement(file, validMaKhsSet);
      setParseResult(parsed);
      setFileName(file.name);

      // Mặc định quét CẢ FILE (không cắt ngày) để không bao giờ bị sót giao dịch cũ như 03/12
      if (parsed.minDateISO && parsed.maxDateISO) {
        setDateFrom(parsed.minDateISO);
        setDateTo(parsed.maxDateISO);
      }
      setActiveTab('high_confidence');
      setKindFilter('all');
      showToast(`Đã đọc ${parsed.transactions.length} giao dịch ghi có từ sao kê!`);
    } catch (err: any) {
      alert('Không đọc được file Excel sao kê VCB: ' + (err?.message || String(err)));
    } finally {
      setIsLoading(false);
      e.target.value = '';
    }
  };

  const reconcileResult = useMemo(() => {
    if (!parseResult) {
      return { items: [], filteredOutByDateCount: 0, previouslyReconciledCount: 0 };
    }
    return reconcileBankTransactions(parseResult.transactions, customers, groups, {
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
      reconciledKeys: config.reconciledBankKeys || [],
      hidePreviouslyReconciled
    });
  }, [parseResult, customers, groups, dateFrom, dateTo, config.reconciledBankKeys, hidePreviouslyReconciled]);

  const counts = useMemo(() => {
    const c = { high_confidence: 0, matched_paid: 0, unmatched: 0 };
    reconcileResult.items.forEach(item => {
      if (item.category === 'high_confidence') c.high_confidence++;
      else if (item.category === 'matched_paid') c.matched_paid++;
      else if (item.category === 'unmatched') c.unmatched++;
    });
    return c;
  }, [reconcileResult.items]);

  const kindCounts = useMemo(() => {
    const k = { all: 0, maKH: 0, footprint: 0, name_phone: 0 };
    reconcileResult.items.forEach(item => {
      if (item.category !== 'high_confidence') return;
      k.all++;
      const top = item.candidates[0];
      const kinds = top?.matchKinds || [];
      if (kinds.includes('maKH')) k.maKH++;
      if (kinds.includes('footprint')) k.footprint++;
      if (kinds.includes('name') || kinds.includes('phone')) k.name_phone++;
    });
    return k;
  }, [reconcileResult.items]);

  const displayedItems = useMemo(() => {
    const qNorm = normalizeBankPayerText(searchTxText);
    const cleanNum = searchTxText.replace(/[.,\s]/g, '');

    return reconcileResult.items.filter(item => {
      if (item.category !== activeTab) return false;

      if (activeTab === 'high_confidence' && kindFilter !== 'all') {
        const top = item.candidates[0];
        const kinds = top?.matchKinds || [];
        if (kindFilter === 'maKH' && !kinds.includes('maKH')) return false;
        if (kindFilter === 'footprint' && !kinds.includes('footprint')) return false;
        if (kindFilter === 'name_phone' && !kinds.includes('name') && !kinds.includes('phone')) return false;
      }

      if (!qNorm && !cleanNum) return true;
      const inDetail = normalizeBankPayerText(item.tx.detail).includes(qNorm);
      const inPayer = normalizeBankPayerText(item.tx.extractedPayer).includes(qNorm);
      const inAmount = cleanNum && String(item.tx.credit).includes(cleanNum);
      const inCand = item.candidates.some(
        cd =>
          normalizeBankPayerText(cd.name).includes(qNorm) ||
          (cd.maKH && cd.maKH.includes(cleanNum || qNorm))
      );
      const inPaid =
        item.matchedPaidCandidate &&
        (normalizeBankPayerText(item.matchedPaidCandidate.name).includes(qNorm) ||
          (item.matchedPaidCandidate.maKH && item.matchedPaidCandidate.maKH.includes(cleanNum || qNorm)));
      return Boolean(inDetail || inPayer || inAmount || inCand || inPaid);
    });
  }, [reconcileResult.items, activeTab, kindFilter, searchTxText]);

  const searchManualCandidates = (query: string): BankReconcileCandidate[] => {
    const qNorm = normalizeBankPayerText(query);
    if (!qNorm || qNorm.length < 2) return [];
    const cleanNum = query.replace(/[.,\s]/g, '');
    const results: BankReconcileCandidate[] = [];

    for (const c of customers) {
      const cleanMa = String(c.maKH || '').replace(/\u200B/g, '').trim();
      const matchMa = cleanNum && cleanMa.includes(cleanNum);
      const matchName = normalizeBankPayerText(c.name).includes(qNorm);
      const matchAddr = c.address && normalizeBankPayerText(c.address).includes(qNorm);
      const matchBal = cleanNum.length >= 4 && String(Math.round(c.balance)).includes(cleanNum);
      const matchFootprint = (c.payerFootprints || []).some(fp => normalizeBankPayerText(fp).includes(qNorm));

      if (matchMa || matchName || matchAddr || matchBal || matchFootprint) {
        results.push({
          type: 'customer',
          id: c.id,
          maKH: cleanMa,
          listType: c.listType,
          name: c.name,
          address: c.address,
          balance: c.balance,
          paid: c.paid,
          amount: c.amount,
          score: (c.balance > 0 ? 50 : 0) + (matchMa ? 40 : 10),
          reasons: [c.balance > 0 ? `Nợ ${formatCurrency(c.balance)}` : 'Đã thu đủ'],
          footprints: c.payerFootprints
        });
      }
      if (results.length >= 15) break;
    }

    return results.sort((a, b) => b.score - a.score).slice(0, 8);
  };

  const toggleExpandDetail = (txKey: string) => {
    setExpandedDetailKeys(prev => {
      const next = new Set(prev);
      if (next.has(txKey)) next.delete(txKey);
      else next.add(txKey);
      return next;
    });
  };

  const getCustomFootprint = (txKey: string, defaultPayer: string, customerName?: string) => {
    if (footprintInputs[txKey] !== undefined) return footprintInputs[txKey];
    if (!defaultPayer) return '';
    if (customerName && normalizeBankPayerText(defaultPayer) === normalizeBankPayerText(customerName)) {
      return '';
    }
    return defaultPayer;
  };

  const matchedPaidKeys = useMemo(
    () => reconcileResult.items.filter(i => i.category === 'matched_paid').map(i => i.tx.txKey),
    [reconcileResult.items]
  );

  const unmatchedKeys = useMemo(
    () => reconcileResult.items.filter(i => i.category === 'unmatched').map(i => i.tx.txKey),
    [reconcileResult.items]
  );

  return (
    <div className="fixed inset-0 bg-slate-50 z-[150] flex flex-col pt-[calc(0.5rem+var(--sat))]">
      {/* Header */}
      <header className="px-3 py-2.5 flex items-center justify-between gap-2 bg-white border-b shadow-xs shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <button onClick={onBack} className="p-1.5 text-slate-800 active:scale-90 shrink-0" title="Quay lại">
            <ChevronLeft size={26} />
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl shrink-0">
              <Landmark size={20} />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-black uppercase italic text-slate-900 truncate">
                Tra Soát Sao Kê VCB
              </h2>
              <p className="text-[10px] font-bold text-slate-500 truncate">
                TK Trần Ngọc Tòng • Chỉ lọc khách chuẩn (Không Nhóm)
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onBackupCloud}
          className="px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black uppercase text-[10px] flex items-center gap-1.5 shadow-sm border-b-2 border-emerald-800 active:scale-95 shrink-0"
          title="Lưu kết quả & Dấu chân lên Google Sheets"
        >
          <CloudUpload size={15} />
          <span>Lưu Cloud</span>
        </button>
      </header>

      <div className="flex-1 overflow-y-auto p-3 space-y-3 pb-24">
        {/* Khu vực nạp file Excel Sao kê VCB */}
        <div className="bg-white border-2 border-dashed border-emerald-300 rounded-2xl p-3.5 shadow-xs space-y-3">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={handleFileChange}
          />
          <button
            type="button"
            disabled={isLoading}
            onClick={() => fileInputRef.current?.click()}
            className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white py-3 px-4 rounded-xl font-black uppercase text-xs flex items-center justify-center gap-2 shadow-md border-b-4 border-emerald-800 active:scale-95 transition-all"
          >
            <FileSpreadsheet size={18} />
            <span>{isLoading ? 'Đang đọc file VCB...' : parseResult ? `Đổi file sao kê khác (${fileName})` : 'Nạp Excel Sao kê Vietcombank (.xlsx / .xls)'}</span>
          </button>

          {parseResult && (
            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[10px] font-black uppercase text-slate-600 flex items-center gap-1">
                  <Calendar size={13} className="text-emerald-600" /> Khoảng ngày sao kê:
                </span>
                <div className="flex gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      setDateFrom(parseResult.minDateISO);
                      setDateTo(parseResult.maxDateISO);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase border active:scale-95 ${
                      dateFrom === parseResult.minDateISO && dateTo === parseResult.maxDateISO
                        ? 'bg-emerald-600 text-white border-emerald-700'
                        : 'bg-slate-100 text-slate-700 border-slate-200'
                    }`}
                  >
                    Cả file
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!parseResult.maxDateISO) return;
                      const d15 = shiftIsoDays(parseResult.maxDateISO, -14);
                      setDateFrom(d15 > parseResult.minDateISO ? d15 : parseResult.minDateISO);
                      setDateTo(parseResult.maxDateISO);
                    }}
                    className="px-2.5 py-1 bg-white text-slate-700 border border-slate-200 rounded-lg text-[10px] font-black uppercase active:scale-95"
                  >
                    15 ngày cuối
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!parseResult.maxDateISO) return;
                      const d7 = shiftIsoDays(parseResult.maxDateISO, -6);
                      setDateFrom(d7 > parseResult.minDateISO ? d7 : parseResult.minDateISO);
                      setDateTo(parseResult.maxDateISO);
                    }}
                    className="px-2.5 py-1 bg-white text-slate-700 border border-slate-200 rounded-lg text-[10px] font-black uppercase active:scale-95"
                  >
                    7 ngày cuối
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[9px] font-black uppercase text-slate-400 ml-1 block">Từ ngày</label>
                  <input
                    type="date"
                    value={dateFrom}
                    onChange={e => setDateFrom(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-black text-slate-800 outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-[9px] font-black uppercase text-slate-400 ml-1 block">Đến ngày</label>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={e => setDateTo(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-1.5 text-xs font-black text-slate-800 outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
                <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                  {hidePreviouslyReconciled ? <EyeOff size={14} className="text-emerald-600" /> : <Eye size={14} className="text-slate-500" />}
                  Ẩn dòng đã khóa/bỏ qua trước ({reconcileResult.previouslyReconciledCount})
                </span>
                <button
                  type="button"
                  onClick={() => setHidePreviouslyReconciled(!hidePreviouslyReconciled)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase ${
                    hidePreviouslyReconciled ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {hidePreviouslyReconciled ? 'Đang BẬT' : 'Đang TẮT'}
                </button>
              </div>
            </div>
          )}
        </div>

        {!parseResult ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2.5 text-xs text-slate-600 font-bold shadow-xs">
            <p className="font-black text-slate-900 uppercase text-xs flex items-center gap-1.5">
              <Sparkles size={16} className="text-emerald-600" /> Cách lọc chuẩn (Cực kỳ đơn giản)
            </p>
            <p>1. Chỉ xét <b>Khách lẻ Bộ 01 &amp; Bộ 02</b> (loại bỏ khách Nhóm).</p>
            <p>2. Chỉ nhận diện giao dịch <b>CHUẨN</b>: có <b>Mã KH</b>, <b>Dấu chân đã lưu</b>, <b>SĐT</b> hoặc <b>Trùng họ tên</b>.</p>
            <p>3. Nếu App <b>Đã ghi Có rồi</b> → Tự động <b>BỎ QUA</b>.</p>
            <p>4. Nếu App <b>Chưa ghi Có</b> → <b>BÁO NGAY</b> ở mục đầu tiên để bấm thu 1 chạm.</p>
          </div>
        ) : (
          <>
            {/* 3 Tab Siêu Rõ Ràng */}
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('high_confidence')}
                className={`p-2.5 rounded-2xl border-2 text-center transition-all ${
                  activeTab === 'high_confidence'
                    ? 'bg-rose-600 text-white border-rose-700 shadow-md'
                    : 'bg-white text-slate-800 border-rose-200'
                }`}
              >
                <span className="block text-xl font-black leading-none tabular-nums">{counts.high_confidence}</span>
                <span className="text-[10px] font-black uppercase mt-1 block">Chưa ghi Có</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('matched_paid')}
                className={`p-2.5 rounded-2xl border-2 text-center transition-all ${
                  activeTab === 'matched_paid'
                    ? 'bg-emerald-600 text-white border-emerald-700 shadow-md'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                <span className="block text-xl font-black leading-none tabular-nums">{counts.matched_paid}</span>
                <span className="text-[10px] font-black uppercase mt-1 block">Đã có App (Bỏ qua)</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('unmatched')}
                className={`p-2.5 rounded-2xl border-2 text-center transition-all ${
                  activeTab === 'unmatched'
                    ? 'bg-slate-700 text-white border-slate-800 shadow-md'
                    : 'bg-white text-slate-500 border-slate-200'
                }`}
              >
                <span className="block text-xl font-black leading-none tabular-nums">{counts.unmatched}</span>
                <span className="text-[10px] font-black uppercase mt-1 block">Không khớp (Bỏ)</span>
              </button>
            </div>

            {/* Ô tìm nhanh + lọc theo Mã/Dấu chân */}
            <div className="space-y-2">
              <div className="relative">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchTxText}
                  onChange={e => setSearchTxText(e.target.value)}
                  placeholder="Tìm nhanh Mã KH (1710), Tên KH, Số tiền (90000)..."
                  className="w-full bg-white border border-slate-200 rounded-xl pl-9 pr-9 py-2.5 text-xs font-bold text-slate-800 outline-none focus:border-emerald-500 shadow-xs"
                />
                {searchTxText && (
                  <button
                    type="button"
                    onClick={() => setSearchTxText('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-500 p-1"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {activeTab === 'high_confidence' && kindCounts.all > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap text-[10px] font-black uppercase">
                  <button
                    type="button"
                    onClick={() => setKindFilter('all')}
                    className={`px-2.5 py-1.5 rounded-lg border ${
                      kindFilter === 'all' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    Tất cả ({kindCounts.all})
                  </button>
                  <button
                    type="button"
                    onClick={() => setKindFilter('maKH')}
                    className={`px-2.5 py-1.5 rounded-lg border ${
                      kindFilter === 'maKH' ? 'bg-blue-600 text-white border-blue-700' : 'bg-white text-blue-700 border-blue-200'
                    }`}
                  >
                    Có Mã KH ({kindCounts.maKH})
                  </button>
                  <button
                    type="button"
                    onClick={() => setKindFilter('footprint')}
                    className={`px-2.5 py-1.5 rounded-lg border ${
                      kindFilter === 'footprint' ? 'bg-indigo-600 text-white border-indigo-700' : 'bg-white text-indigo-700 border-indigo-200'
                    }`}
                  >
                    Theo Dấu chân ({kindCounts.footprint})
                  </button>
                  <button
                    type="button"
                    onClick={() => setKindFilter('name_phone')}
                    className={`px-2.5 py-1.5 rounded-lg border ${
                      kindFilter === 'name_phone' ? 'bg-emerald-600 text-white border-emerald-700' : 'bg-white text-emerald-700 border-emerald-200'
                    }`}
                  >
                    Theo Tên / SĐT ({kindCounts.name_phone})
                  </button>
                </div>
              )}
            </div>

            {/* Banner giải thích trạng thái rõ ràng cho từng Tab */}
            {activeTab === 'high_confidence' && counts.high_confidence > 0 && (
              <div className="bg-rose-50 border-2 border-rose-200 rounded-xl p-3 flex items-center gap-2.5">
                <AlertTriangle size={20} className="text-rose-600 shrink-0" />
                <p className="text-xs font-black text-rose-800 uppercase leading-snug">
                  BÁO CÓ {counts.high_confidence} KHÁCH HÀNG CHƯA GHI CÓ TRÊN APP (Khách đã CK đúng Mã KH / Dấu chân / Tên)!
                </p>
              </div>
            )}

            {activeTab === 'matched_paid' && counts.matched_paid > 0 && (
              <div className="space-y-2">
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 text-[11px] font-bold text-emerald-800">
                  ✅ Các giao dịch này đã khớp chuẩn với khách <b>ĐÃ THU TRÊN APP</b> nên hệ thống tự động bỏ qua. Bạn có thể bấm nút bên dưới để khóa cho lần nạp sau khỏi hiện lại.
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onConfirmBatchChecked(matchedPaidKeys, dateTo || parseResult.maxDateISO);
                    showToast(`Đã khóa ${matchedPaidKeys.length} dòng Đã có App!`);
                  }}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 px-3 rounded-xl font-black uppercase text-[11px] flex items-center justify-center gap-1.5 active:scale-95 shadow-sm"
                >
                  <CheckCheck size={16} />
                  <span>Khóa toàn bộ {matchedPaidKeys.length} dòng Đã có App (Lần sau không hiện)</span>
                </button>
              </div>
            )}

            {activeTab === 'unmatched' && counts.unmatched > 0 && (
              <div className="space-y-2">
                <div className="bg-slate-100 border border-slate-200 rounded-xl p-2.5 text-[11px] font-bold text-slate-600">
                  ⚪ Các dòng này không có Mã KH, chưa có Dấu chân và không trùng Tên/SĐT → <b>Bỏ qua theo quy tắc chuẩn</b>. (Chỉ dùng tìm tay bên dưới nếu có khách mới gửi ảnh Zalo cần lưu Dấu chân).
                </div>
                <button
                  type="button"
                  onClick={() => {
                    onConfirmBatchChecked(unmatchedKeys, dateTo || parseResult.maxDateISO);
                    showToast(`Đã bỏ qua & ẩn ${unmatchedKeys.length} dòng không khớp!`);
                  }}
                  className="w-full bg-slate-700 hover:bg-slate-800 text-white py-2 px-3 rounded-xl font-black uppercase text-[10px] flex items-center justify-center gap-1.5 active:scale-95"
                >
                  <Ban size={14} />
                  <span>Ẩn &amp; Bỏ qua toàn bộ {unmatchedKeys.length} dòng không khớp</span>
                </button>
              </div>
            )}

            {/* Danh sách hiển thị */}
            <div className="space-y-3">
              {displayedItems.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-1.5">
                  {activeTab === 'high_confidence' && counts.high_confidence === 0 ? (
                    <>
                      <p className="text-sm font-black text-emerald-700 uppercase">✅ Không có khách nào bị sót!</p>
                      <p className="text-xs font-bold text-slate-500">
                        Mọi giao dịch ghi đúng Mã KH / Dấu chân / Tên trong file đều đã được ghi Có trên App.
                      </p>
                    </>
                  ) : (
                    <p className="text-xs font-bold text-slate-400">
                      Không có giao dịch nào trong mục này.
                    </p>
                  )}
                </div>
              ) : (
                displayedItems.map(item => {
                  const { tx } = item;
                  const isExpanded = expandedDetailKeys.has(tx.txKey);

                  // TAB 2: ĐÃ GHI CÓ TRÊN APP (Gọn nhẹ)
                  if (item.category === 'matched_paid' && item.matchedPaidCandidate) {
                    const paidCand = item.matchedPaidCandidate;
                    const customFp = getCustomFootprint(tx.txKey, tx.extractedPayer, paidCand.name);
                    return (
                      <div key={tx.txKey} className="bg-white border border-emerald-200 rounded-2xl p-3 shadow-xs space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="bg-slate-100 text-slate-700 text-[10px] font-black px-2 py-0.5 rounded-md">
                                {tx.dateStr}
                              </span>
                              <span className="bg-emerald-100 text-emerald-800 text-[10px] font-black px-2 py-0.5 rounded-md">
                                ĐÃ CÓ APP • BỎ QUA
                              </span>
                            </div>
                            <p className="text-xs font-black text-emerald-950 uppercase mt-1 truncate">
                              [{paidCand.listType === 'list2' ? 'Bộ 2' : 'Bộ 1'} - {paidCand.maKH}] {paidCand.name}
                            </p>
                            <p className="text-[10px] font-bold text-emerald-700">
                              App đã thu: {formatCurrency(paidCand.paid)} • {paidCand.reasons.join(' • ')}
                            </p>
                          </div>
                          <span className="text-sm font-black text-emerald-700 shrink-0 tabular-nums">
                            +{formatCurrency(tx.credit)}
                          </span>
                        </div>

                        <div
                          onClick={() => toggleExpandDetail(tx.txKey)}
                          className="bg-slate-50 border border-slate-100 rounded-xl px-2.5 py-1.5 text-[10px] font-bold text-slate-500 cursor-pointer"
                        >
                          <p className={isExpanded ? 'break-words' : 'line-clamp-1'}>{tx.detail}</p>
                        </div>

                        {customFp && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => onApproveCustomerPayment(paidCand.id, paidCand.paid, customFp, tx.txKey, tx.dateISO)}
                              className="px-2.5 py-1 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-lg text-[10px] font-black uppercase active:scale-95"
                            >
                              + Lưu dấu chân "{customFp}" &amp; Khóa
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  }

                  // TAB 1: CHƯA GHI CÓ TRÊN APP (Nổi bật nhất, 1 chạm thu)
                  if (item.category === 'high_confidence') {
                    const topCand = item.candidates[0];
                    const customFp = getCustomFootprint(tx.txKey, tx.extractedPayer, topCand?.name);
                    return (
                      <div key={tx.txKey} className="bg-white border-2 border-rose-300 rounded-2xl p-3.5 shadow-sm space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="bg-slate-100 text-slate-700 text-[10px] font-black px-2 py-0.5 rounded-md">
                                {tx.dateStr}
                              </span>
                              <span className="bg-rose-600 text-white text-[10px] font-black px-2 py-0.5 rounded-md uppercase">
                                CHƯA GHI CÓ TRÊN APP
                              </span>
                              {tx.extractedMaKHs.length > 0 && (
                                <span className="bg-blue-100 text-blue-800 text-[10px] font-black px-2 py-0.5 rounded-md">
                                  Mã CK: {tx.extractedMaKHs.join(', ')}
                                </span>
                              )}
                            </div>

                            {tx.extractedPayer && (
                              <p className="text-[11px] font-black text-indigo-800 uppercase mt-1 flex items-center gap-1">
                                <Footprints size={13} className="shrink-0 text-indigo-500" />
                                <span className="truncate">Người CK: {tx.extractedPayer}</span>
                              </p>
                            )}
                          </div>

                          <div className="text-right shrink-0">
                            <span className="text-lg font-black text-emerald-700 block tabular-nums">
                              +{formatCurrency(tx.credit)}
                            </span>
                          </div>
                        </div>

                        {/* Nội dung gốc từ sao kê */}
                        <div
                          onClick={() => toggleExpandDetail(tx.txKey)}
                          className="bg-slate-50 border border-slate-100 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-slate-600 cursor-pointer"
                        >
                          <p className={isExpanded ? 'break-words' : 'line-clamp-2'}>{tx.detail}</p>
                        </div>

                        {/* Ô chỉnh Dấu chân */}
                        <div className="flex items-center gap-1.5 bg-indigo-50/70 border border-indigo-100 rounded-xl px-2.5 py-1.5">
                          <Footprints size={13} className="text-indigo-500 shrink-0" />
                          <span className="text-[10px] font-black text-indigo-700 uppercase shrink-0">Dấu chân:</span>
                          <input
                            type="text"
                            value={customFp}
                            onChange={e => setFootprintInputs(prev => ({ ...prev, [tx.txKey]: e.target.value }))}
                            placeholder="(Tùy chọn) Tên người chuyển hộ để nhớ tháng sau..."
                            className="flex-1 min-w-0 bg-transparent text-[11px] font-black text-slate-800 uppercase outline-none"
                          />
                        </div>

                        {/* Khách hàng khớp CHUẨN */}
                        <div className="space-y-2">
                          {item.candidates.map(cand => {
                            const isExactAmount = Math.round(cand.balance) === tx.credit;
                            const diffAmount = tx.credit - Math.round(cand.balance);
                            const fpForCand = getCustomFootprint(tx.txKey, tx.extractedPayer, cand.name);
                            return (
                              <div
                                key={cand.id}
                                className={`p-3 rounded-xl border space-y-2 ${
                                  isExactAmount ? 'bg-amber-50/80 border-amber-300' : 'bg-slate-50 border-slate-200'
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="min-w-0">
                                    <p className="text-sm font-black text-slate-900 uppercase break-words">
                                      <span className="text-blue-700">[{cand.listType === 'list2' ? 'Bộ 2' : 'Bộ 1'} - {cand.maKH}]</span> {cand.name}
                                    </p>
                                    {cand.address && (
                                      <p className="text-[10px] font-bold text-slate-500 truncate">ĐC: {cand.address}</p>
                                    )}
                                    <div className="flex flex-wrap gap-1 mt-1">
                                      {cand.reasons.map((r, rIdx) => (
                                        <span
                                          key={rIdx}
                                          className={`text-[10px] font-black px-2 py-0.5 rounded-md border ${
                                            r.startsWith('Có Mã KH')
                                              ? 'bg-blue-600 text-white border-blue-700'
                                              : r.startsWith('Dấu chân')
                                                ? 'bg-indigo-600 text-white border-indigo-700'
                                                : 'bg-white text-slate-700 border-slate-200'
                                          }`}
                                        >
                                          {r}
                                        </span>
                                      ))}
                                    </div>
                                  </div>

                                  <div className="text-right shrink-0">
                                    <span className="text-xs font-black text-rose-600 block tabular-nums">
                                      Nợ App: {formatCurrency(cand.balance)}
                                    </span>
                                    {!isExactAmount && (
                                      <span className="text-[10px] font-black text-amber-700 block tabular-nums">
                                        {diffAmount > 0 ? `CK dư +${formatCurrency(diffAmount)}` : `Còn thiếu ${formatCurrency(Math.abs(diffAmount))}`}
                                      </span>
                                    )}
                                  </div>
                                </div>

                                <div className="flex gap-1.5">
                                  {isExactAmount ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        const totalToPay = Math.round(cand.paid + cand.balance);
                                        onApproveCustomerPayment(cand.id, totalToPay, fpForCand, tx.txKey, tx.dateISO);
                                      }}
                                      className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 px-3 rounded-xl font-black uppercase text-xs flex items-center justify-center gap-1.5 shadow-sm active:scale-95"
                                    >
                                      <CheckCheck size={16} />
                                      <span>Ghi Có &amp; Thu Đủ ({formatCurrency(cand.balance)})</span>
                                    </button>
                                  ) : (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onApproveCustomerPayment(cand.id, Math.round(cand.paid + tx.credit), fpForCand, tx.txKey, tx.dateISO);
                                        }}
                                        className="flex-1 bg-blue-600 hover:bg-blue-700 text-white py-2.5 px-3 rounded-xl font-black uppercase text-[11px] flex items-center justify-center gap-1 shadow-sm active:scale-95"
                                      >
                                        <CheckCheck size={15} />
                                        <span>Ghi Có đúng số CK (+{formatCurrency(tx.credit)})</span>
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const totalToPay = Math.round(cand.paid + cand.balance);
                                          onApproveCustomerPayment(cand.id, totalToPay, fpForCand, tx.txKey, tx.dateISO);
                                        }}
                                        className="px-3 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black uppercase text-[10px] active:scale-95 shrink-0"
                                      >
                                        Thu đủ hết
                                      </button>
                                    </>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => onSkipTransaction(tx.txKey, tx.dateISO)}
                                    className="px-2.5 py-2 bg-slate-200 hover:bg-slate-300 text-slate-700 rounded-xl font-black uppercase text-[10px] active:scale-95 shrink-0"
                                  >
                                    Bỏ qua
                                  </button>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  }

                  // TAB 3: KHÔNG KHỚP CHUẨN (Bỏ qua mặc định, có tìm tay nếu cần gắn dấu chân)
                  const manualQuery = manualSearchByTx[tx.txKey] || '';
                  const manualCandidates = manualQuery.trim().length >= 2 ? searchManualCandidates(manualQuery) : [];
                  const manualFp = getCustomFootprint(tx.txKey, tx.extractedPayer);

                  return (
                    <div key={tx.txKey} className="bg-white border border-slate-200 rounded-2xl p-3 shadow-xs space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="bg-slate-100 text-slate-700 text-[10px] font-black px-2 py-0.5 rounded-md">
                              {tx.dateStr}
                            </span>
                            <span className="text-[10px] font-mono font-bold text-slate-400">
                              CT: {tx.docNo}
                            </span>
                          </div>
                          {tx.extractedPayer && (
                            <p className="text-[11px] font-black text-slate-700 uppercase mt-1 truncate">
                              Người CK: {tx.extractedPayer}
                            </p>
                          )}
                        </div>
                        <span className="text-sm font-black text-slate-700 shrink-0 tabular-nums">
                          +{formatCurrency(tx.credit)}
                        </span>
                      </div>

                      <div
                        onClick={() => toggleExpandDetail(tx.txKey)}
                        className="bg-slate-50 border border-slate-100 rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-slate-600 cursor-pointer"
                      >
                        <p className={isExpanded ? 'break-words' : 'line-clamp-2'}>{tx.detail}</p>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <div className="relative flex-1">
                          <Plus size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            value={manualQuery}
                            onChange={e => setManualSearchByTx(prev => ({ ...prev, [tx.txKey]: e.target.value }))}
                            placeholder="Nếu biết của hộ nào: gõ Mã KH / Tên để gắn & Lưu Dấu chân..."
                            className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-7 py-1.5 text-[11px] font-bold text-slate-700 outline-none focus:border-blue-400"
                          />
                          {manualQuery && (
                            <button
                              type="button"
                              onClick={() => setManualSearchByTx(prev => ({ ...prev, [tx.txKey]: '' }))}
                              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-500"
                            >
                              <X size={13} />
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => onSkipTransaction(tx.txKey, tx.dateISO)}
                          className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl text-[10px] font-black uppercase shrink-0 active:scale-95"
                        >
                          Bỏ qua
                        </button>
                      </div>

                      {manualCandidates.length > 0 && (
                        <div className="space-y-1 max-h-44 overflow-y-auto border border-blue-100 rounded-xl p-1.5 bg-blue-50/40">
                          {manualCandidates.map(mc => (
                            <div key={mc.id} className="flex items-center justify-between gap-2 bg-white p-2 rounded-lg border border-slate-100">
                              <div className="min-w-0">
                                <p className="text-[11px] font-black text-slate-800 uppercase truncate">
                                  [{mc.listType === 'list2' ? 'B2' : 'B1'}-{mc.maKH}] {mc.name}
                                </p>
                                <p className="text-[10px] font-bold text-slate-500 truncate">
                                  Nợ: <b className="text-rose-600">{formatCurrency(mc.balance)}</b> • {mc.address}
                                </p>
                              </div>
                              <div className="flex gap-1 shrink-0">
                                {mc.balance > 0 ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const fullPay = Math.round(mc.paid + mc.balance);
                                      onApproveCustomerPayment(mc.id, fullPay, manualFp, tx.txKey, tx.dateISO);
                                    }}
                                    className="px-2.5 py-1.5 bg-emerald-600 text-white rounded-lg text-[10px] font-black uppercase active:scale-95"
                                  >
                                    Thu + Lưu dấu
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onApproveCustomerPayment(mc.id, mc.paid, manualFp, tx.txKey, tx.dateISO);
                                    }}
                                    className="px-2.5 py-1.5 bg-indigo-600 text-white rounded-lg text-[10px] font-black uppercase active:scale-95"
                                  >
                                    Lưu dấu &amp; Khóa
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
