
export interface Customer {
  id: string;
  maKH: string;
  name: string;
  address: string;
  phoneLandlord: string; // SĐT Chủ nhà
  phoneTenant: string;   // SĐT Khách thuê (Dùng để liên lạc chính)
  phone: string;         // Alias cho phoneTenant để tương thích ngược
  newIndex: number;
  oldIndex: number;
  volume: number;
  amount: number;
  oldDebt: number;
  paid: number;
  balance: number;
  listType: 'list1' | 'list2';
  status: 'paid' | 'unpaid';
  isZalo?: boolean;       // Co tai khoan Zalo (tu Excel)
  isZaloFriend?: boolean; // Da ket ban Zalo (nguoi dung tu danh dau)
  isProcessed?: boolean;  // Da gui bill/copy bill trong ky nay
  note?: string;
  installDate?: string; // Ngay lap dat (YYYY-MM)
  recordDate?: string;  // Ngay ghi nuoc thu cong (YYYY-MM-DD)
  isSubMeter?: boolean;  // Tích là đồng hồ phụ, không cộng dồn tiêu thụ
  vatTaxCode?: string;     // Mã số thuế VAT
  vatEmail?: string;       // Email nhận hóa đơn VAT
  vatCompanyName?: string; // Tên công ty/Hộ kinh doanh VAT
  isVatRegistered?: boolean; // Đã đăng ký nhận hóa đơn VAT
  payerFootprints?: string[]; // Danh sách dấu chân người thanh toán hộ (tên/SĐT không dấu)
  updatedAt?: number; // Thoi diem cap nhat gan nhat (timestamp)
}

export interface GroupMember {
  maKH: string;
  source: 'list1' | 'list2';
}

export interface WaterGroup {
  id: string;
  name: string;
  masterSdt: string;
  members: GroupMember[]; // Danh sach thanh vien kem nguon du lieu
  oldIndex?: number;      // Chỉ số tổng nhóm (Cũ)
  newIndex?: number;      // Chỉ số tổng nhóm (Mới)
  updatedAt?: number;     // Ngày ghi chỉ số nhóm
  isProcessed?: boolean;  // Track if group bill is copied/processed
}

export interface SystemConfig {
  waterRate: number;
  bankId: string;
  accountNo: string;
  accountName: string;
  // Group Bank Account
  groupBankId?: string;
  groupAccountNo?: string;
  groupAccountName?: string;
  sheetUrl: string;
  globalMessage: string;
  lastSyncTime?: number;
  lastSyncAction?: 'upload' | 'download';
  // Opening readings for Loss Tracking
  master1Initial?: number;
  master2Initial?: number;
  masterInitialDate?: string;
  globalRecordDate?: string; // Ngày ghi nước thủ công toàn cục được giữ lại cho tất cả KH ghi sau
  reconciledBankKeys?: string[]; // Danh sách khóa giao dịch sao kê NH đã tra soát/bỏ qua (chống trùng 30 ngày)
  lastReconcileDate?: string;    // Mốc ngày cuối của lần tra soát sao kê trước (YYYY-MM-DD)
}

export interface LossRecord {
  id: string;
  period: string; // e.g., "11"
  month: string;  // e.g., "Nov-25"
  master1New: number;
  master1Old: number;
  master2New: number;
  master2Old: number;
  list1Volume: number;
  list2Volume: number;
  createdAt: number;
}

export interface DailySupplyReading {
  id: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  master1: number;
  master2: number;
  consumption1?: number; // Calculated: reading today - reading yesterday (or initial)
  consumption2?: number; // Calculated: reading today - reading yesterday (or initial)
  notes?: string;
  updatedAt: number;
}

export interface CustomerHistoryRecord {
  sheetName: string;
  periodLabel: string;
  sheetTitle?: string;
  found: boolean;
  maKH?: string;
  name?: string;
  newIndex: number;
  oldIndex: number;
  consumption: number;
  amount: number;
  oldDebt: number;
  paid: number;
  remainingDebt: number;
  isProcessed?: boolean;
  updatedAt?: number;
  note?: string;
}

export interface BankStatementTx {
  txKey: string;
  rowIndex: number;
  dateStr: string;
  dateISO: string;
  docNo: string;
  credit: number;
  balanceAfter: number;
  detail: string;
  extractedPayer: string;
  extractedMaKHs: string[];
  extractedPhones?: string[];
}

export interface BankStatementParseResult {
  transactions: BankStatementTx[];
  totalRowsScanned: number;
  ignoredNonCreditOrInterest: number;
  minDateISO: string;
  maxDateISO: string;
  accountNo?: string;
}

export interface BankReconcileCandidate {
  type: 'customer' | 'group';
  id: string;
  maKH?: string;
  listType?: 'list1' | 'list2';
  name: string;
  address?: string;
  balance: number;
  paid: number;
  amount: number;
  score: number;
  reasons: string[];
  matchKinds?: ('maKH' | 'footprint' | 'phone' | 'name')[];
  footprints?: string[];
}

export type BankReconcileCategory = 'high_confidence' | 'amount_match' | 'matched_paid' | 'unmatched' | 'previously_reconciled';

export interface BankReconcileItem {
  tx: BankStatementTx;
  category: BankReconcileCategory;
  candidates: BankReconcileCandidate[];
  matchedPaidCandidate?: BankReconcileCandidate;
  paidMatchConfidence?: 'identity' | 'amount_only';
  sameAmountPaidHints?: BankReconcileCandidate[];
}

export type ViewState = 'list' | 'edit' | 'detail' | 'quick_record' | 'config' | 'stats' | 'edit_customer' | 'add_customer' | 'edit_message_template' | 'group_list' | 'group_detail' | 'verify' | 'loss_management' | 'loss_daily_record' | 'loss_daily_history' | 'agent_view' | 'water_cutoff_notice' | 'bank_reconcile';
