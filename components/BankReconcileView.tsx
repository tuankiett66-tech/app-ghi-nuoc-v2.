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
  Users,
  CloudUpload,
  Filter,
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

export const BankReconcileView: React.FC<BankReconcileViewProps> = ({
  customers,
  groups,
  config,
  onBack,
  onApproveCustomerPayment,
  onApproveGroupPayment,
  onSkipTransaction,
  onConfirmBatchChecked,
  onBackupCloud,
  showToast
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [parseResult, setParseResult] = useState<BankStatementParseResult | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [isLoading, setIsLoading] = useState(false);

  const [dateFrom, setDateFrom] = useState<string>(config.lastReconcileDate || '');
  const [dateTo, setDateTo] = useState<string>('');
  const [hidePreviouslyReconciled, setHidePreviouslyReconciled] = useState<boolean>(true);
  const [activeSubTab, setActiveSubTab] = useState<'high_confidence' | 'amount_match' | 'unmatched' | 'matched_paid'>('high_confidence');
  const [searchTxText, setSearchTxText] = useState<string>('');

  // Bộ lọc phụ trực quan giúp thu hẹp nhanh trên 1.800 hộ
  const [paidFilterMode, setPaidFilterMode] = useState<'all' | 'identity' | 'amount_only'>('all');
  const [listFilter, setListFilter] = useState<'all' | 'list1' | 'list2'>('all');
  const [amountBandFilter, setAmountBandFilter] = useState<'all' | 'under200' | '200to500' | 'over500'>('all');
  const [onlyWithCodeOrPhone, setOnlyWithCodeOrPhone] = useState<boolean>(false);

  // State tìm kiếm thủ công theo từng giao dịch (cho trường hợp lệch tiền hoặc chuyển hộ lạ)
  const [manualSearchByTx, setManualSearchByTx] = useState<Record<string, string>>({});
  const [expandedDetailKeys, setExpandedDetailKeys] = useState<Set<string>>(new Set());
  const [footprintInputs, setFootprintInputs] = useState<Record<string, string>>({});

  const validMaKhsSet = useMemo(() => {
    return new Set(customers.map(c => String(c.maKH || '').trim()).filter(Boolean));
  }, [customers]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsLoading(true);
    try {
      const parsed = await parseVietcombankStatement(file, validMaKhsSet);
      setParseResult(parsed);
      setFileName(file.name);

      // Mặc định thông minh: nếu đã có mốc lastReconcileDate trong khoảng file -> dùng từ mốc đó; ngược lại mặc định 15 ngày gần nhất của file
      if (parsed.maxDateISO) {
        setDateTo(parsed.maxDateISO);
        if (config.lastReconcileDate && config.lastReconcileDate >= parsed.minDateISO && config.lastReconcileDate <= parsed.maxDateISO) {
          setDateFrom(config.lastReconcileDate);
        } else {
          const fifteenDaysAgo = shiftIsoDays(parsed.maxDateISO, -14);
          setDateFrom(fifteenDaysAgo > parsed.minDateISO ? fifteenDaysAgo : parsed.minDateISO);
        }
      }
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
    const c = {
      high_confidence: 0,
      amount_match: 0,
      unmatched: 0,
      matched_paid: 0
    };
    reconcileResult.items.forEach(item => {
      if (item.category === 'high_confidence') c.high_confidence++;
      else if (item.category === 'amount_match') c.amount_match++;
      else if (item.category === 'unmatched') c.unmatched++;
      else if (item.category === 'matched_paid') c.matched_paid++;
    });
    return c;
  }, [reconcileResult.items]);

  const paidSubCounts = useMemo(() => {
    let identity = 0;
    let amountOnly = 0;
    reconcileResult.items.forEach(item => {
      if (item.category === 'matched_paid') {
        if (item.paidMatchConfidence === 'amount_only') amountOnly++;
        else identity++;
      }
    });
    return { identity, amountOnly, total: identity + amountOnly };
  }, [reconcileResult.items]);

  const displayedItems = useMemo(() => {
    const qNorm = normalizeBankPayerText(searchTxText);
    const cleanNum = searchTxText.replace(/[.,\s]/g, '');
    return reconcileResult.items.filter(item => {
      if (item.category === 'previously_reconciled') return false;
      if (item.category !== activeSubTab) return false;

      // Lọc con trong tab Đã có App (Khớp Tên/Mã/Dấu vs Chỉ khớp tiền)
      if (activeSubTab === 'matched_paid' && paidFilterMode !== 'all') {
        const isAmountOnly = item.paidMatchConfidence === 'amount_only';
        if (paidFilterMode === 'identity' && isAmountOnly) return false;
        if (paidFilterMode === 'amount_only' && !isAmountOnly) return false;
      }

      // Lọc theo Bộ 01 / Bộ 02
      if (listFilter !== 'all') {
        const hasInPaid = item.matchedPaidCandidate?.listType === listFilter;
        const hasInCand = item.candidates.some(cd => cd.listType === listFilter);
        const hasInHint = (item.sameAmountPaidHints || []).some(h => h.listType === listFilter);
        if (!hasInPaid && !hasInCand && !hasInHint) return false;
      }

      // Lọc theo mức tiền
      if (amountBandFilter === 'under200' && item.tx.credit >= 200000) return false;
      if (amountBandFilter === '200to500' && (item.tx.credit < 200000 || item.tx.credit > 500000)) return false;
      if (amountBandFilter === 'over500' && item.tx.credit <= 500000) return false;

      // Lọc chỉ dòng có Mã KH hoặc SĐT trong nội dung CK
      if (onlyWithCodeOrPhone) {
        const hasCode = item.tx.extractedMaKHs.length > 0;
        const hasPhone = (item.tx.extractedPhones || []).length > 0;
        if (!hasCode && !hasPhone) return false;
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
      const inHint = (item.sameAmountPaidHints || []).some(
        h =>
          normalizeBankPayerText(h.name).includes(qNorm) ||
          (h.maKH && h.maKH.includes(cleanNum || qNorm))
      );
      return Boolean(inDetail || inPayer || inAmount || inCand || inPaid || inHint);
    });
  }, [reconcileResult.items, activeSubTab, paidFilterMode, listFilter, amountBandFilter, onlyWithCodeOrPhone, searchTxText]);

  const searchManualCandidates = (query: string): BankReconcileCandidate[] => {
    const qNorm = normalizeBankPayerText(query);
    if (!qNorm || qNorm.length < 2) return [];
    const cleanNum = query.replace(/[.,\s]/g, '');
    const results: BankReconcileCandidate[] = [];

    for (const c of customers) {
      const matchMa = cleanNum && String(c.maKH || '').includes(cleanNum);
      const matchName = normalizeBankPayerText(c.name).includes(qNorm);
      const matchAddr = c.address && normalizeBankPayerText(c.address).includes(qNorm);
      const matchBal = cleanNum.length >= 4 && String(Math.round(c.balance)).includes(cleanNum);
      const matchFootprint = (c.payerFootprints || []).some(fp => normalizeBankPayerText(fp).includes(qNorm));

      if (matchMa || matchName || matchAddr || matchBal || matchFootprint) {
        results.push({
          type: 'customer',
          id: c.id,
          maKH: c.maKH,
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

  const getCustomFootprint = (txKey: string, defaultPayer: string) => {
    return footprintInputs[txKey] !== undefined ? footprintInputs[txKey] : defaultPayer;
  };

  const verifiedMatchedPaidKeys = useMemo(
    () => reconcileResult.items.filter(i => i.category === 'matched_paid' && i.paidMatchConfidence !== 'amount_only').map(i => i.tx.txKey),
    [reconcileResult.items]
  );

  const totalMatchedPaidKeys = useMemo(
    () => reconcileResult.items.filter(i => i.category === 'matched_paid').map(i => i.tx.txKey),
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
                Lọc chống trùng 30N • Lưu dấu chân KH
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
            <span>{isLoading ? 'Đang phân tích file VCB...' : parseResult ? `Đổi file sao kê khác (${fileName})` : 'Nạp Excel Sao kê Vietcombank (.xlsx / .xls)'}</span>
          </button>

          {config.lastReconcileDate && (
            <p className="text-[11px] font-bold text-slate-500 text-center">
              Mốc tra soát gần nhất đã lưu: <b className="text-emerald-700">{config.lastReconcileDate.split('-').reverse().join('/')}</b>
            </p>
          )}

          {parseResult && (
            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              {/* Chọn khoảng ngày lọc chuẩn */}
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[10px] font-black uppercase text-slate-600 flex items-center gap-1">
                  <Calendar size={13} className="text-emerald-600" /> Lọc theo ngày hiệu lực:
                </span>
                <div className="flex gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      if (!parseResult.maxDateISO) return;
                      const d15 = shiftIsoDays(parseResult.maxDateISO, -14);
                      setDateFrom(d15 > parseResult.minDateISO ? d15 : parseResult.minDateISO);
                      setDateTo(parseResult.maxDateISO);
                    }}
                    className="px-2 py-1 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-lg text-[10px] font-black uppercase active:scale-95"
                  >
                    15 ngày cuối
                  </button>
                  {config.lastReconcileDate && (
                    <button
                      type="button"
                      onClick={() => {
                        setDateFrom(config.lastReconcileDate || '');
                        setDateTo(parseResult.maxDateISO);
                      }}
                      className="px-2 py-1 bg-blue-50 text-blue-700 border border-blue-200 rounded-lg text-[10px] font-black uppercase active:scale-95"
                    >
                      Từ {config.lastReconcileDate.split('-').slice(1).reverse().join('/')}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setDateFrom(parseResult.minDateISO);
                      setDateTo(parseResult.maxDateISO);
                    }}
                    className="px-2 py-1 bg-slate-100 text-slate-700 border border-slate-200 rounded-lg text-[10px] font-black uppercase active:scale-95"
                  >
                    Cả file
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
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-black text-slate-800 outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-[9px] font-black uppercase text-slate-400 ml-1 block">Đến ngày</label>
                  <input
                    type="date"
                    value={dateTo}
                    onChange={e => setDateTo(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl px-2.5 py-2 text-xs font-black text-slate-800 outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 bg-slate-50 px-3 py-2 rounded-xl border border-slate-200">
                <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                  {hidePreviouslyReconciled ? <EyeOff size={14} className="text-emerald-600" /> : <Eye size={14} className="text-slate-500" />}
                  Chống trùng: Ẩn dòng đã tra soát trước ({reconcileResult.previouslyReconciledCount})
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

              {/* Thống kê lọc đầu vào */}
              <div className="grid grid-cols-3 gap-1.5 text-center bg-slate-100/70 p-2 rounded-xl text-[10px] font-bold text-slate-600">
                <div>
                  <span className="block text-slate-400 text-[9px] uppercase">Tiền vào hợp lệ</span>
                  <b className="text-slate-900">{parseResult.transactions.length} dòng</b>
                </div>
                <div>
                  <span className="block text-slate-400 text-[9px] uppercase">Loại lãi/ngoài ngày</span>
                  <b className="text-amber-700">{parseResult.ignoredNonCreditOrInterest + reconcileResult.filteredOutByDateCount} dòng</b>
                </div>
                <div>
                  <span className="block text-slate-400 text-[9px] uppercase">Ẩn trùng kỳ trước</span>
                  <b className="text-emerald-700">{reconcileResult.previouslyReconciledCount} dòng</b>
                </div>
              </div>
            </div>
          )}
        </div>

        {!parseResult ? (
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-2.5 text-xs text-slate-600 font-bold shadow-xs">
            <p className="font-black text-slate-900 uppercase text-xs flex items-center gap-1.5">
              <Sparkles size={16} className="text-emerald-600" /> Quy trình tra soát mỗi 15 ngày
            </p>
            <p>1. Bạn vẫn xem Zalo & bấm <b>Thu đủ</b> hằng ngày như bình thường.</p>
            <p>2. Sau 15 ngày tải file Excel sao kê VCB nạp vào đây (dù file xuất 30 ngày vẫn tự lọc theo ngày & mã chứng từ để không trùng).</p>
            <p>3. App tự gạch các hộ <b>Đã thu trên App</b> và chỉ lọc nổi bật những khách <b>chuyển khoản mà quên báo Zalo</b>.</p>
            <p>4. Khi bấm duyệt 1 chạm, tên người chuyển hộ (vợ/chồng/con) được lưu thành <b>Dấu chân KH</b> cho các tháng sau nhận ra ngay.</p>
          </div>
        ) : (
          <>
            {/* 4 Tab phân loại */}
            <div className="grid grid-cols-4 gap-1.5">
              <button
                type="button"
                onClick={() => setActiveSubTab('high_confidence')}
                className={`p-2 rounded-xl border text-center transition-all ${
                  activeSubTab === 'high_confidence'
                    ? 'bg-amber-500 text-white border-amber-600 shadow-sm'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                <span className="block text-base font-black leading-none">{counts.high_confidence}</span>
                <span className="text-[9px] font-black uppercase mt-1 block truncate">Mã/Dấu chân</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSubTab('amount_match')}
                className={`p-2 rounded-xl border text-center transition-all ${
                  activeSubTab === 'amount_match'
                    ? 'bg-orange-500 text-white border-orange-600 shadow-sm'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                <span className="block text-base font-black leading-none">{counts.amount_match}</span>
                <span className="text-[9px] font-black uppercase mt-1 block truncate">Lọc Số Tiền</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSubTab('unmatched')}
                className={`p-2 rounded-xl border text-center transition-all ${
                  activeSubTab === 'unmatched'
                    ? 'bg-rose-600 text-white border-rose-700 shadow-sm'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                <span className="block text-base font-black leading-none">{counts.unmatched}</span>
                <span className="text-[9px] font-black uppercase mt-1 block truncate">Khác / Lệch</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSubTab('matched_paid')}
                className={`p-2 rounded-xl border text-center transition-all ${
                  activeSubTab === 'matched_paid'
                    ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                <span className="block text-base font-black leading-none">{counts.matched_paid}</span>
                <span className="text-[9px] font-black uppercase mt-1 block truncate">Đã có App</span>
              </button>
            </div>

            {/* Ô lọc nhanh & bộ lọc thuộc tính */}
            <div className="space-y-2">
              <div className="relative">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchTxText}
                  onChange={e => setSearchTxText(e.target.value)}
                  placeholder="Lọc nhanh số tiền (216000), tên người CK, Mã KH..."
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

              {/* Thanh Bộ lọc nhanh (Bộ / Mức tiền / Mã-SĐT) */}
              <div className="flex items-center gap-1.5 flex-wrap text-[10px] font-black uppercase">
                <div className="flex bg-white border border-slate-200 rounded-lg p-0.5">
                  {(['all', 'list1', 'list2'] as const).map(lf => (
                    <button
                      key={lf}
                      type="button"
                      onClick={() => setListFilter(lf)}
                      className={`px-2 py-1 rounded-md transition-all ${
                        listFilter === lf ? 'bg-blue-600 text-white' : 'text-slate-600'
                      }`}
                    >
                      {lf === 'all' ? '2 Bộ' : lf === 'list1' ? 'Bộ 01' : 'Bộ 02'}
                    </button>
                  ))}
                </div>

                <div className="flex bg-white border border-slate-200 rounded-lg p-0.5">
                  {([
                    { id: 'all', label: 'Mọi tiền' },
                    { id: 'under200', label: '<200k' },
                    { id: '200to500', label: '200-500k' },
                    { id: 'over500', label: '>500k' }
                  ] as const).map(ab => (
                    <button
                      key={ab.id}
                      type="button"
                      onClick={() => setAmountBandFilter(ab.id)}
                      className={`px-2 py-1 rounded-md transition-all ${
                        amountBandFilter === ab.id ? 'bg-slate-800 text-white' : 'text-slate-600'
                      }`}
                    >
                      {ab.label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setOnlyWithCodeOrPhone(!onlyWithCodeOrPhone)}
                  className={`px-2.5 py-1.5 rounded-lg border transition-all ${
                    onlyWithCodeOrPhone
                      ? 'bg-amber-500 text-white border-amber-600'
                      : 'bg-white text-slate-600 border-slate-200'
                  }`}
                >
                  Có Mã KH / SĐT
                </button>
              </div>

              {/* Bộ lọc con riêng cho Tab Đã có App */}
              {activeSubTab === 'matched_paid' && paidSubCounts.total > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap bg-emerald-50/70 border border-emerald-200 p-2 rounded-xl text-[10px] font-black uppercase">
                  <button
                    type="button"
                    onClick={() => setPaidFilterMode('all')}
                    className={`px-2.5 py-1 rounded-lg border ${
                      paidFilterMode === 'all'
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    Tất cả ({paidSubCounts.total})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaidFilterMode('identity')}
                    className={`px-2.5 py-1 rounded-lg border ${
                      paidFilterMode === 'identity'
                        ? 'bg-emerald-600 text-white border-emerald-700'
                        : 'bg-white text-emerald-700 border-emerald-200'
                    }`}
                  >
                    ✅ Khớp Tên/Mã/SĐT/Dấu ({paidSubCounts.identity})
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaidFilterMode('amount_only')}
                    className={`px-2.5 py-1 rounded-lg border ${
                      paidFilterMode === 'amount_only'
                        ? 'bg-amber-500 text-white border-amber-600'
                        : 'bg-white text-amber-700 border-amber-200'
                    }`}
                  >
                    ⚠️ Chỉ khớp tiền ({paidSubCounts.amountOnly})
                  </button>
                </div>
              )}
            </div>

            {/* Nút khóa sổ an toàn cho tab Đã có App */}
            {activeSubTab === 'matched_paid' && totalMatchedPaidKeys.length > 0 && (
              <div className="space-y-1.5">
                {verifiedMatchedPaidKeys.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      onConfirmBatchChecked(verifiedMatchedPaidKeys, dateTo || parseResult.maxDateISO);
                      showToast(`Đã khóa sổ ${verifiedMatchedPaidKeys.length} dòng khớp chuẩn Tên/Mã/SĐT/Dấu chân!`);
                    }}
                    className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 px-3 rounded-xl font-black uppercase text-[11px] flex items-center justify-center gap-1.5 active:scale-95 shadow-sm"
                  >
                    <CheckCheck size={16} />
                    <span>Khóa sổ nhanh {verifiedMatchedPaidKeys.length} dòng khớp chuẩn (Đúng Tên/Mã/Dấu)</span>
                  </button>
                )}
                {paidSubCounts.amountOnly > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      if (!confirm(`Có ${paidSubCounts.amountOnly} dòng CHỈ KHỚP TIỀN + NGÀY (khác tên người CK). Bạn chắc chắn muốn khóa sổ cả ${totalMatchedPaidKeys.length} dòng?`)) return;
                      onConfirmBatchChecked(totalMatchedPaidKeys, dateTo || parseResult.maxDateISO);
                      showToast(`Đã khóa sổ toàn bộ ${totalMatchedPaidKeys.length} dòng Đã có App!`);
                    }}
                    className="w-full bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 py-2 px-3 rounded-xl font-black uppercase text-[10px] flex items-center justify-center gap-1.5 active:scale-95"
                  >
                    <span>Khóa sổ cả {paidSubCounts.amountOnly} dòng chỉ khớp tiền (khi đã rà xong)</span>
                  </button>
                )}
              </div>
            )}

            {/* Danh sách giao dịch */}
            <div className="space-y-3">
              {displayedItems.length === 0 ? (
                <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs font-bold text-slate-400">
                  Không có giao dịch nào phù hợp bộ lọc trong mục này.
                </div>
              ) : (
                displayedItems.map(item => {
                  const { tx } = item;
                  const manualQuery = manualSearchByTx[tx.txKey] || '';
                  const manualCandidates = manualQuery.trim().length >= 2 ? searchManualCandidates(manualQuery) : [];
                  const isExpanded = expandedDetailKeys.has(tx.txKey);
                  const customFootprint = getCustomFootprint(tx.txKey, tx.extractedPayer);

                  return (
                    <div key={tx.txKey} className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs space-y-2.5">
                      {/* Header dòng sao kê */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="bg-slate-100 text-slate-700 text-[10px] font-black px-2 py-0.5 rounded-md">
                              {tx.dateStr}
                            </span>
                            <span className="text-[10px] font-mono font-bold text-slate-400">
                              CT: {tx.docNo}
                            </span>
                            {tx.extractedMaKHs.length > 0 && (
                              <span className="bg-amber-100 text-amber-800 text-[10px] font-black px-2 py-0.5 rounded-md">
                                Mã: {tx.extractedMaKHs.join(', ')}
                              </span>
                            )}
                          </div>

                          {tx.extractedPayer && (
                            <p className="text-xs font-black text-indigo-800 uppercase mt-1 flex items-center gap-1">
                              <Footprints size={13} className="shrink-0 text-indigo-500" />
                              <span className="truncate">Người CK: {tx.extractedPayer}</span>
                            </p>
                          )}
                        </div>

                        <div className="text-right shrink-0">
                          <span className="text-base font-black text-emerald-700 block">
                            +{formatCurrency(tx.credit)}
                          </span>
                        </div>
                      </div>

                      {/* Nội dung gốc từ sao kê */}
                      <div
                        onClick={() => toggleExpandDetail(tx.txKey)}
                        className="bg-slate-50 border border-slate-100 rounded-xl px-2.5 py-2 text-[11px] font-bold text-slate-600 cursor-pointer"
                      >
                        <p className={isExpanded ? 'break-words' : 'line-clamp-2'}>{tx.detail}</p>
                      </div>

                      {/* Tab Đã có trên App */}
                      {item.category === 'matched_paid' && item.matchedPaidCandidate && (
                        item.paidMatchConfidence === 'amount_only' ? (
                          <div className="bg-amber-50 border border-amber-200 rounded-xl p-2.5 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-[10px] font-black text-amber-800 uppercase">
                                ⚠️ Chưa trùng tên người CK — Có {(item.sameAmountPaidHints || [item.matchedPaidCandidate]).length} hộ đã thu cùng {formatCurrency(tx.credit)} (±3 ngày):
                              </p>
                              <button
                                type="button"
                                onClick={() => onConfirmBatchChecked([tx.txKey], tx.dateISO)}
                                className="px-2.5 py-1 bg-slate-800 text-white rounded-lg text-[10px] font-black uppercase shrink-0 active:scale-95"
                              >
                                Chỉ khóa dòng
                              </button>
                            </div>
                            <div className="space-y-1">
                              {(item.sameAmountPaidHints && item.sameAmountPaidHints.length > 0
                                ? item.sameAmountPaidHints
                                : [item.matchedPaidCandidate]
                              ).map(hint => (
                                <div key={hint.id} className="flex items-center justify-between gap-2 bg-white border border-amber-100 rounded-lg p-2">
                                  <div className="min-w-0">
                                    <p className="text-[11px] font-black text-slate-800 uppercase truncate">
                                      [{hint.listType === 'list2' ? 'Bộ 2' : 'Bộ 1'}] {hint.maKH} - {hint.name}
                                    </p>
                                    <p className="text-[10px] font-bold text-slate-500">
                                      Đã thu: {formatCurrency(hint.paid)} • {hint.reasons.join(' + ')}
                                    </p>
                                  </div>
                                  {customFootprint && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onApproveCustomerPayment(
                                          hint.id,
                                          hint.paid,
                                          customFootprint,
                                          tx.txKey,
                                          tx.dateISO
                                        );
                                      }}
                                      className="px-2 py-1.5 bg-amber-600 text-white rounded-lg text-[9px] font-black uppercase shrink-0 active:scale-95"
                                    >
                                      Đúng hộ này (Lưu dấu)
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        ) : (
                          <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-2.5 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-xs font-black text-emerald-900 uppercase truncate">
                                  ✅ [{item.matchedPaidCandidate.listType === 'list2' ? 'Bộ 2' : 'Bộ 1'}] {item.matchedPaidCandidate.maKH} - {item.matchedPaidCandidate.name}
                                </p>
                                <p className="text-[10px] font-bold text-emerald-700">
                                  Đã thu trên App: {formatCurrency(item.matchedPaidCandidate.paid)} • {item.matchedPaidCandidate.reasons.join(' + ')}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  if (
                                    customFootprint &&
                                    normalizeBankPayerText(customFootprint) !== normalizeBankPayerText(item.matchedPaidCandidate!.name)
                                  ) {
                                    onApproveCustomerPayment(
                                      item.matchedPaidCandidate!.id,
                                      item.matchedPaidCandidate!.paid,
                                      customFootprint,
                                      tx.txKey,
                                      tx.dateISO
                                    );
                                  } else {
                                    onConfirmBatchChecked([tx.txKey], tx.dateISO);
                                  }
                                }}
                                className="px-2.5 py-1.5 bg-emerald-600 text-white rounded-lg text-[10px] font-black uppercase shrink-0 active:scale-95"
                              >
                                {customFootprint && normalizeBankPayerText(customFootprint) !== normalizeBankPayerText(item.matchedPaidCandidate.name)
                                  ? 'Khóa & Lưu dấu'
                                  : 'Khóa dòng'}
                              </button>
                            </div>
                          </div>
                        )
                      )}

                      {/* Các tab cần xử lý: Khớp cao / Lọc số tiền / Khác */}
                      {item.category !== 'matched_paid' && (
                        <>
                          {/* Cho phép sửa nhanh Dấu chân trước khi bấm Lưu */}
                          <div className="flex items-center gap-1.5 bg-indigo-50/60 border border-indigo-100 rounded-xl px-2.5 py-1.5">
                            <Footprints size={13} className="text-indigo-500 shrink-0" />
                            <span className="text-[10px] font-black text-indigo-700 uppercase shrink-0">Dấu chân lưu:</span>
                            <input
                              type="text"
                              value={customFootprint}
                              onChange={e => setFootprintInputs(prev => ({ ...prev, [tx.txKey]: e.target.value }))}
                              placeholder="Tên người chuyển hộ để nhớ cho tháng sau..."
                              className="flex-1 min-w-0 bg-transparent text-[11px] font-black text-slate-800 uppercase outline-none"
                            />
                          </div>

                          {/* Ứng viên gợi ý từ App */}
                          {item.candidates.length > 0 && (
                            <div className="space-y-1.5">
                              <p className="text-[10px] font-black uppercase text-slate-500 flex items-center gap-1">
                                <Filter size={11} /> Gợi ý khớp ({item.candidates.length}):
                              </p>
                              {item.candidates.map(cand => {
                                const isExactAmount = Math.round(cand.balance) === tx.credit;
                                const diffAmount = tx.credit - Math.round(cand.balance);
                                return (
                                  <div
                                    key={`${cand.type}-${cand.id}`}
                                    className={`p-2.5 rounded-xl border space-y-2 ${
                                      isExactAmount
                                        ? 'bg-amber-50/60 border-amber-200'
                                        : 'bg-slate-50 border-slate-200'
                                    }`}
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="min-w-0">
                                        <p className="text-xs font-black text-slate-900 uppercase break-words">
                                          {cand.type === 'group' ? (
                                            <span className="inline-flex items-center gap-1 text-indigo-700">
                                              <Users size={13} /> {cand.name}
                                            </span>
                                          ) : (
                                            <>
                                              <span className="text-blue-700">[{cand.listType === 'list2' ? 'Bộ 2' : 'Bộ 1'} - {cand.maKH}]</span> {cand.name}
                                            </>
                                          )}
                                        </p>
                                        {cand.address && (
                                          <p className="text-[10px] font-bold text-slate-500 truncate">ĐC: {cand.address}</p>
                                        )}
                                        <div className="flex flex-wrap gap-1 mt-1">
                                          {cand.reasons.map((r, rIdx) => (
                                            <span
                                              key={rIdx}
                                              className="bg-white border border-slate-200 text-slate-700 text-[9px] font-black px-1.5 py-0.5 rounded"
                                            >
                                              {r}
                                            </span>
                                          ))}
                                          {cand.footprints && cand.footprints.length > 0 && (
                                            <span className="bg-indigo-100 text-indigo-800 text-[9px] font-black px-1.5 py-0.5 rounded">
                                              Đã lưu {cand.footprints.length} dấu chân
                                            </span>
                                          )}
                                        </div>
                                      </div>

                                      <div className="text-right shrink-0">
                                        <span className="text-xs font-black text-rose-600 block">
                                          Nợ: {formatCurrency(cand.balance)}
                                        </span>
                                        {!isExactAmount && (
                                          <span className="text-[9px] font-black text-amber-700 block">
                                            {diffAmount > 0 ? `Dư +${formatCurrency(diffAmount)}` : `Thiếu ${formatCurrency(Math.abs(diffAmount))}`}
                                          </span>
                                        )}
                                      </div>
                                    </div>

                                    <div className="flex gap-1.5">
                                      {cand.type === 'customer' ? (
                                        <>
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const totalToPay = Math.round(cand.paid + cand.balance);
                                              onApproveCustomerPayment(cand.id, totalToPay, customFootprint, tx.txKey, tx.dateISO);
                                            }}
                                            className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white py-2 px-2.5 rounded-lg font-black uppercase text-[10px] flex items-center justify-center gap-1 shadow-xs active:scale-95"
                                          >
                                            <CheckCheck size={14} />
                                            <span>Thu đủ + Lưu dấu chân</span>
                                          </button>
                                          {!isExactAmount && (
                                            <button
                                              type="button"
                                              onClick={() => {
                                                onApproveCustomerPayment(cand.id, Math.round(cand.paid + tx.credit), customFootprint, tx.txKey, tx.dateISO);
                                              }}
                                              className="px-2.5 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-black uppercase text-[10px] active:scale-95 shrink-0"
                                            >
                                              Thu {formatCurrency(tx.credit)}
                                            </button>
                                          )}
                                        </>
                                      ) : (
                                        <button
                                          type="button"
                                          onClick={() => onApproveGroupPayment(cand.id, tx.txKey, tx.dateISO)}
                                          className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white py-2 px-2.5 rounded-lg font-black uppercase text-[10px] flex items-center justify-center gap-1 shadow-xs active:scale-95"
                                        >
                                          <CheckCheck size={14} />
                                          <span>Thu đủ cả Nhóm</span>
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {/* Gợi ý hộ ĐÃ THU trùng số tiền ±3 ngày (giúp phân biệt khi chuyển khoản hộ khác tên) */}
                          {item.sameAmountPaidHints && item.sameAmountPaidHints.length > 0 && (
                            <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-2 space-y-1">
                              <p className="text-[10px] font-black uppercase text-amber-800">
                                💡 Lưu ý: Cũng có {item.sameAmountPaidHints.length} hộ ĐÃ THU trên App đúng {formatCurrency(tx.credit)} (±3 ngày):
                              </p>
                              {item.sameAmountPaidHints.map(hint => (
                                <div key={hint.id} className="flex items-center justify-between gap-2 bg-white border border-amber-100 rounded-lg px-2 py-1.5">
                                  <span className="text-[10px] font-bold text-slate-700 truncate">
                                    [{hint.listType === 'list2' ? 'B2' : 'B1'}-{hint.maKH}] {hint.name} ({hint.reasons.slice(0, 2).join(', ')})
                                  </span>
                                  {customFootprint && (
                                    <button
                                      type="button"
                                      onClick={() => onApproveCustomerPayment(hint.id, hint.paid, customFootprint, tx.txKey, tx.dateISO)}
                                      className="px-2 py-1 bg-amber-600 text-white rounded text-[9px] font-black uppercase shrink-0 active:scale-95"
                                    >
                                      Là hộ này (Lưu dấu)
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          )}

                          {/* Ô tìm kiếm gắn thủ công cho mọi hộ */}
                          <div className="pt-1 space-y-1.5">
                            <div className="relative">
                              <Plus size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                              <input
                                type="text"
                                value={manualQuery}
                                onChange={e => setManualSearchByTx(prev => ({ ...prev, [tx.txKey]: e.target.value }))}
                                placeholder="Tìm tay Mã KH / Tên / Địa chỉ để gắn hộ này..."
                                className="w-full bg-slate-50 border border-slate-200 rounded-xl pl-8 pr-8 py-1.5 text-[11px] font-bold text-slate-700 outline-none focus:border-blue-400"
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
                                      {mc.balance > 0 && (
                                        <button
                                          type="button"
                                          onClick={() => {
                                            const fullPay = Math.round(mc.paid + mc.balance);
                                            onApproveCustomerPayment(mc.id, fullPay, customFootprint, tx.txKey, tx.dateISO);
                                          }}
                                          className="px-2 py-1.5 bg-emerald-600 text-white rounded-lg text-[10px] font-black uppercase shrink-0 active:scale-95"
                                        >
                                          Thu đủ
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const payVal = mc.balance > 0 ? Math.round(mc.paid + tx.credit) : mc.paid;
                                          onApproveCustomerPayment(mc.id, payVal, customFootprint, tx.txKey, tx.dateISO);
                                        }}
                                        className="px-2 py-1.5 bg-blue-600 text-white rounded-lg text-[10px] font-black uppercase shrink-0 active:scale-95"
                                      >
                                        {mc.balance > 0 ? 'Theo CK' : 'Lưu dấu'}
                                      </button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>

                          {/* Nút Bỏ qua nếu không phải tiền nước */}
                          <div className="flex justify-end pt-1 border-t border-slate-100">
                            <button
                              type="button"
                              onClick={() => onSkipTransaction(tx.txKey, tx.dateISO)}
                              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg text-[10px] font-black uppercase flex items-center gap-1 active:scale-95"
                            >
                              <Ban size={12} />
                              <span>Bỏ qua (Không phải tiền nước)</span>
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  );
                })
              )}
            </div>

            {activeSubTab === 'unmatched' && displayedItems.length > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2 text-[11px] font-bold text-amber-800">
                <AlertTriangle size={16} className="shrink-0 text-amber-600 mt-0.5" />
                <p>Các giao dịch không phải tiền nước hãy bấm "Bỏ qua" để lần sau nạp lại file 30 ngày không hiện trùng.</p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
