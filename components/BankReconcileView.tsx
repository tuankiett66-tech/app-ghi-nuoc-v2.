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
  Sparkles,
  Ban,
  Pencil,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import {
  BankReconcileCandidate,
  BankStatementParseResult,
  BankStatementTx,
  Customer,
  SystemConfig,
  WaterGroup
} from '../types';
import {
  formatCurrency,
  formatShortBankDetail,
  isSameAsCustomerName,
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

interface EditDraftState {
  customer: Customer | null;
  searchQuery: string;
  payMode: 'full' | 'ck' | 'custom';
  customPayAmount: string;
  footprintText: string;
}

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

  const [showDateControls, setShowDateControls] = useState<boolean>(false);
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [hidePreviouslyReconciled, setHidePreviouslyReconciled] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<SimpleTab>('high_confidence');
  const [kindFilter, setKindFilter] = useState<KindFilter>('all');
  const [searchTxText, setSearchTxText] = useState<string>('');

  const [sessionHiddenKeys, setSessionHiddenKeys] = useState<Set<string>>(new Set());
  const [expandedDetailKeys, setExpandedDetailKeys] = useState<Set<string>>(new Set());
  const [footprintInputs, setFootprintInputs] = useState<Record<string, string>>({});
  const [editDraftByTx, setEditDraftByTx] = useState<Record<string, EditDraftState | undefined>>({});

  const validMaKhsSet = useMemo(() => {
    return new Set(
      customers
        .map(c => String(c.maKH || '').replace(/\u200B/g, '').trim())
        .filter(Boolean)
    );
  }, [customers]);

  const totalSavedFootprints = useMemo(() => {
    return customers.reduce((sum, c) => sum + (Array.isArray(c.payerFootprints) ? c.payerFootprints.length : 0), 0);
  }, [customers]);

  const markSessionHidden = (keys: string[]) => {
    setSessionHiddenKeys(prev => {
      const next = new Set(prev);
      keys.forEach(k => next.add(k));
      return next;
    });
  };

  const mergedReconciledKeys = useMemo(() => {
    const set = new Set<string>(config.reconciledBankKeys || []);
    sessionHiddenKeys.forEach(k => set.add(k));
    return Array.from(set);
  }, [config.reconciledBankKeys, sessionHiddenKeys]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setIsLoading(true);
    try {
      const parsed = await parseVietcombankStatement(file, validMaKhsSet);
      setParseResult(parsed);
      setFileName(file.name);
      setEditDraftByTx({});
      setShowDateControls(false);

      if (parsed.minDateISO && parsed.maxDateISO) {
        setDateFrom(parsed.minDateISO);
        setDateTo(parsed.maxDateISO);
      }
      setActiveTab('high_confidence');
      setKindFilter('all');
      showToast(`Đã đọc ${parsed.transactions.length} giao dịch ghi có!`);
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
      reconciledKeys: mergedReconciledKeys,
      hidePreviouslyReconciled
    });
  }, [parseResult, customers, groups, dateFrom, dateTo, mergedReconciledKeys, hidePreviouslyReconciled]);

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
      const kinds = item.candidates[0]?.matchKinds || [];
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
        const kinds = item.candidates[0]?.matchKinds || [];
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

  const searchCustomersForEdit = (query: string, creditAmount: number): Customer[] => {
    const qNorm = normalizeBankPayerText(query);
    const cleanNum = query.replace(/[.,\s]/g, '');

    if (!qNorm && !cleanNum) {
      return customers
        .filter(c => c.balance > 0 && Math.round(c.balance) === creditAmount)
        .slice(0, 6);
    }

    if (qNorm.length < 2 && cleanNum.length < 2) return [];
    const results: { cust: Customer; rank: number }[] = [];

    for (const c of customers) {
      const cleanMa = String(c.maKH || '').replace(/\u200B/g, '').trim();
      const matchExactMa = cleanNum && cleanMa === cleanNum;
      const matchMa = cleanNum && cleanMa.includes(cleanNum);
      const matchName = qNorm && normalizeBankPayerText(c.name).includes(qNorm);
      const matchAddr = qNorm && c.address && normalizeBankPayerText(c.address).includes(qNorm);
      const matchBal = cleanNum.length >= 4 && String(Math.round(c.balance)).includes(cleanNum);
      const matchFp = qNorm && (c.payerFootprints || []).some(fp => normalizeBankPayerText(fp).includes(qNorm));

      if (matchExactMa || matchMa || matchName || matchAddr || matchBal || matchFp) {
        let rank = c.balance > 0 ? 50 : 0;
        if (matchExactMa) rank += 100;
        else if (matchMa) rank += 40;
        if (Math.round(c.balance) === creditAmount) rank += 35;
        results.push({ cust: c, rank });
      }
      if (results.length >= 25) break;
    }

    return results.sort((a, b) => b.rank - a.rank).slice(0, 8).map(r => r.cust);
  };

  const toggleExpandDetail = (txKey: string) => {
    setExpandedDetailKeys(prev => {
      const next = new Set(prev);
      if (next.has(txKey)) next.delete(txKey);
      else next.add(txKey);
      return next;
    });
  };

  const getCleanFootprintForCustomer = (
    txKey: string,
    defaultPayer: string,
    customerName?: string,
    existingFootprints?: string[]
  ): string => {
    if (footprintInputs[txKey] !== undefined) return footprintInputs[txKey];
    const clean = (defaultPayer || '').trim();
    if (!clean) return '';
    if (customerName && isSameAsCustomerName(clean, customerName)) return '';
    const cleanNorm = normalizeBankPayerText(clean);
    if (
      Array.isArray(existingFootprints) &&
      existingFootprints.some(fp => normalizeBankPayerText(fp) === cleanNorm)
    ) {
      return '';
    }
    return clean;
  };

  const openEditMode = (tx: BankStatementTx, initialCand?: BankReconcileCandidate) => {
    const initialCust = initialCand ? customers.find(c => c.id === initialCand.id) || null : null;
    const isExact = initialCust ? Math.round(initialCust.balance) === tx.credit : false;
    setEditDraftByTx(prev => ({
      ...prev,
      [tx.txKey]: {
        customer: initialCust,
        searchQuery: '',
        payMode: initialCust && isExact ? 'full' : 'ck',
        customPayAmount: String(tx.credit),
        footprintText:
          getCleanFootprintForCustomer(tx.txKey, tx.extractedPayer, initialCust?.name, initialCust?.payerFootprints) ||
          tx.extractedPayer ||
          ''
      }
    }));
  };

  const closeEditMode = (txKey: string) => {
    setEditDraftByTx(prev => ({ ...prev, [txKey]: undefined }));
  };

  const handleSaveEdit = (tx: BankStatementTx, draft: EditDraftState) => {
    if (!draft.customer) {
      showToast('Vui lòng chọn đúng Khách hàng cần lưu!');
      return;
    }
    const cust = draft.customer;
    let totalPaid = cust.paid;

    if (cust.balance > 0) {
      if (draft.payMode === 'full') {
        totalPaid = Math.round(cust.paid + cust.balance);
      } else if (draft.payMode === 'ck') {
        totalPaid = Math.round(cust.paid + tx.credit);
      } else {
        const customAdd = parseInt(draft.customPayAmount.replace(/\D/g, ''), 10) || 0;
        totalPaid = Math.round(cust.paid + customAdd);
      }
    }

    const fp = draft.footprintText.trim();
    markSessionHidden([tx.txKey]);
    closeEditMode(tx.txKey);
    onApproveCustomerPayment(cust.id, totalPaid, fp, tx.txKey, tx.dateISO);
  };

  const handleSkip = (tx: BankStatementTx) => {
    markSessionHidden([tx.txKey]);
    closeEditMode(tx.txKey);
    onSkipTransaction(tx.txKey, tx.dateISO);
  };

  const handleThuDu = (tx: BankStatementTx, cand: BankReconcileCandidate, fp: string) => {
    const totalToPay = Math.round(cand.paid + cand.balance);
    markSessionHidden([tx.txKey]);
    closeEditMode(tx.txKey);
    onApproveCustomerPayment(cand.id, totalToPay, fp, tx.txKey, tx.dateISO);
  };

  const matchedPaidKeys = useMemo(
    () => reconcileResult.items.filter(i => i.category === 'matched_paid').map(i => i.tx.txKey),
    [reconcileResult.items]
  );

  const unmatchedKeys = useMemo(
    () => reconcileResult.items.filter(i => i.category === 'unmatched').map(i => i.tx.txKey),
    [reconcileResult.items]
  );

  const formatShortReason = (reasons: string[]) => {
    const kept: string[] = [];
    reasons.forEach(r => {
      if (r.startsWith('Có Mã KH')) kept.push(r.replace('Có ', ''));
      else if (r.startsWith('Dấu chân:')) kept.push(r);
      else if (r === 'Trùng tên KH') kept.push('Đúng tên');
      else if (r === 'Khớp SĐT') kept.push('Đúng SĐT');
      else if (r.startsWith('Thu cùng ngày')) kept.push('Cùng ngày');
    });
    return kept.length > 0 ? kept.join(' · ') : reasons.slice(0, 2).join(' · ');
  };

  const renderEditPanel = (tx: BankStatementTx, draft: EditDraftState) => {
    const matchedList = searchCustomersForEdit(draft.searchQuery, tx.credit);
    const selectedCust = draft.customer;

    return (
      <div className="bg-blue-50 border-2 border-blue-300 rounded-xl p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm font-black text-blue-900 uppercase flex items-center gap-1.5">
            <Pencil size={15} /> Gắn đúng KH &amp; Lưu Dấu chân
          </p>
          <button
            type="button"
            onClick={() => closeEditMode(tx.txKey)}
            className="text-slate-600 hover:text-slate-900 px-2 py-1 text-xs font-black uppercase bg-white border border-slate-200 rounded-lg"
          >
            Đóng
          </button>
        </div>

        {/* 1. Tìm KH đúng */}
        <div className="space-y-2">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={draft.searchQuery}
              onChange={e =>
                setEditDraftByTx(prev => ({
                  ...prev,
                  [tx.txKey]: { ...draft, searchQuery: e.target.value }
                }))
              }
              placeholder="Gõ Mã KH, Tên KH hoặc số tiền..."
              className="w-full bg-white border border-blue-300 rounded-xl pl-9 pr-9 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-blue-600"
            />
            {draft.searchQuery && (
              <button
                type="button"
                onClick={() =>
                  setEditDraftByTx(prev => ({
                    ...prev,
                    [tx.txKey]: { ...draft, searchQuery: '' }
                  }))
                }
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-500 p-1"
              >
                <X size={16} />
              </button>
            )}
          </div>

          {!draft.searchQuery && matchedList.length > 0 && (
            <p className="text-[13px] font-bold text-emerald-800">
              Gợi ý hộ đang nợ đúng +{formatCurrency(tx.credit)}:
            </p>
          )}

          {matchedList.length > 0 && (
            <div className="max-h-52 overflow-y-auto space-y-1.5">
              {matchedList.map(mc => {
                const isSelected = selectedCust?.id === mc.id;
                const cleanMa = String(mc.maKH || '').replace(/\u200B/g, '').trim();
                return (
                  <button
                    key={mc.id}
                    type="button"
                    onClick={() => {
                      const isExact = Math.round(mc.balance) === tx.credit;
                      setEditDraftByTx(prev => ({
                        ...prev,
                        [tx.txKey]: {
                          ...draft,
                          customer: mc,
                          payMode: isExact ? 'full' : 'ck',
                          customPayAmount: String(tx.credit)
                        }
                      }));
                    }}
                    className={`w-full text-left px-3 py-2.5 rounded-xl border flex items-center justify-between gap-2 transition-all ${
                      isSelected
                        ? 'bg-blue-600 text-white border-blue-700'
                        : 'bg-white text-slate-900 border-slate-200 hover:border-blue-400'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-black uppercase truncate">
                        [{mc.listType === 'list2' ? 'B2' : 'B1'}-{cleanMa}] {mc.name}
                      </p>
                      <p className={`text-[12px] font-semibold truncate ${isSelected ? 'text-blue-100' : 'text-slate-600'}`}>
                        ĐC: {mc.address || '---'}
                      </p>
                    </div>
                    <span className={`text-sm font-black shrink-0 tabular-nums ${isSelected ? 'text-white' : mc.balance > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                      {mc.balance > 0 ? `Nợ ${formatCurrency(mc.balance)}` : 'Đã thu'}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* 2. KH đã chọn + Số tiền */}
        {selectedCust && (
          <div className="bg-white border border-blue-200 rounded-xl p-3 space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <p className="text-sm font-black text-blue-900 uppercase">
                [{selectedCust.listType === 'list2' ? 'B2' : 'B1'}-{String(selectedCust.maKH).replace(/\u200B/g, '')}] {selectedCust.name}
              </p>
              <span className="text-sm font-black text-rose-600 tabular-nums">
                {selectedCust.balance > 0 ? `Nợ ${formatCurrency(selectedCust.balance)}` : 'Đã thu trên App'}
              </span>
            </div>

            {selectedCust.balance > 0 && (
              <div className="flex gap-2 flex-wrap">
                <button
                  type="button"
                  onClick={() => setEditDraftByTx(prev => ({ ...prev, [tx.txKey]: { ...draft, payMode: 'full' } }))}
                  className={`px-3 py-2 rounded-lg text-xs font-black uppercase border ${
                    draft.payMode === 'full'
                      ? 'bg-emerald-600 text-white border-emerald-700'
                      : 'bg-slate-50 text-slate-800 border-slate-300'
                  }`}
                >
                  Thu đủ ({formatCurrency(selectedCust.balance)})
                </button>
                <button
                  type="button"
                  onClick={() => setEditDraftByTx(prev => ({ ...prev, [tx.txKey]: { ...draft, payMode: 'ck' } }))}
                  className={`px-3 py-2 rounded-lg text-xs font-black uppercase border ${
                    draft.payMode === 'ck'
                      ? 'bg-blue-600 text-white border-blue-700'
                      : 'bg-slate-50 text-slate-800 border-slate-300'
                  }`}
                >
                  Theo CK ({formatCurrency(tx.credit)})
                </button>
                <button
                  type="button"
                  onClick={() => setEditDraftByTx(prev => ({ ...prev, [tx.txKey]: { ...draft, payMode: 'custom' } }))}
                  className={`px-3 py-2 rounded-lg text-xs font-black uppercase border ${
                    draft.payMode === 'custom'
                      ? 'bg-amber-600 text-white border-amber-700'
                      : 'bg-slate-50 text-slate-800 border-slate-300'
                  }`}
                >
                  Số khác
                </button>
              </div>
            )}

            {selectedCust.balance > 0 && draft.payMode === 'custom' && (
              <input
                type="number"
                value={draft.customPayAmount}
                onChange={e =>
                  setEditDraftByTx(prev => ({
                    ...prev,
                    [tx.txKey]: { ...draft, customPayAmount: e.target.value }
                  }))
                }
                placeholder="Nhập số tiền thực thu..."
                className="w-full bg-slate-50 border border-amber-400 rounded-xl px-3 py-2 text-sm font-black text-slate-900 outline-none"
              />
            )}
          </div>
        )}

        {/* 3. Dấu chân sẽ lưu (Tâm điểm) */}
        <div className="space-y-1">
          <label className="text-[13px] font-black text-indigo-800 flex items-center gap-1.5">
            <Footprints size={15} /> Dấu chân lưu lại (tháng sau tự nhận diện):
          </label>
          <input
            type="text"
            value={draft.footprintText}
            onChange={e =>
              setEditDraftByTx(prev => ({
                ...prev,
                [tx.txKey]: { ...draft, footprintText: e.target.value }
              }))
            }
            placeholder="Tên người chuyển hộ hoặc SĐT..."
            className="w-full bg-white border-2 border-indigo-300 rounded-xl px-3 py-2.5 text-sm font-black text-slate-900 uppercase outline-none focus:border-indigo-600"
          />
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            disabled={!selectedCust}
            onClick={() => handleSaveEdit(tx, draft)}
            className="flex-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white py-2.5 px-4 rounded-xl font-black uppercase text-sm flex items-center justify-center gap-1.5 shadow-sm active:scale-95"
          >
            <CheckCheck size={18} />
            <span>Lưu KH &amp; Dấu chân</span>
          </button>
          <button
            type="button"
            onClick={() => closeEditMode(tx.txKey)}
            className="px-4 py-2.5 bg-white border border-slate-300 text-slate-700 rounded-xl font-black uppercase text-sm active:scale-95"
          >
            Hủy
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 bg-slate-100 z-[150] flex flex-col pt-[calc(0.5rem+var(--sat))]">
      {/* Header gọn, căn giữa max-w-3xl */}
      <header className="bg-white border-b border-slate-200 shadow-xs shrink-0">
        <div className="max-w-3xl mx-auto px-3 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button onClick={onBack} className="p-1.5 text-slate-800 active:scale-90 shrink-0" title="Quay lại">
              <ChevronLeft size={26} />
            </button>
            <div className="p-2 bg-emerald-100 text-emerald-700 rounded-xl shrink-0">
              <Landmark size={20} />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-black uppercase text-slate-900 truncate leading-tight">
                Tra Soát VCB
              </h2>
              <p className="text-xs font-bold text-indigo-700 truncate flex items-center gap-1">
                <Footprints size={13} className="shrink-0" />
                <span>Đã nhớ {totalSavedFootprints} dấu chân KH</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onBackupCloud}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-black uppercase text-xs flex items-center gap-1.5 shadow-sm active:scale-95 shrink-0"
          >
            <CloudUpload size={16} />
            <span>Lưu Cloud</span>
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-y-auto pb-24">
        <div className="max-w-3xl mx-auto p-3 space-y-3">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            className="hidden"
            onChange={handleFileChange}
          />

          {/* Khu vực nạp file (tự thu gọn còn 1 dòng khi đã nạp file) */}
          {!parseResult ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4 shadow-xs">
              <button
                type="button"
                disabled={isLoading}
                onClick={() => fileInputRef.current?.click()}
                className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white py-3.5 px-4 rounded-xl font-black uppercase text-sm flex items-center justify-center gap-2 shadow-sm active:scale-95"
              >
                <FileSpreadsheet size={20} />
                <span>{isLoading ? 'Đang đọc file sao kê...' : 'Nạp Excel Sao kê VCB (.xlsx / .xls)'}</span>
              </button>

              <div className="space-y-2 text-sm font-semibold text-slate-700 leading-relaxed">
                <p className="font-black text-slate-900 flex items-center gap-1.5">
                  <Sparkles size={16} className="text-emerald-600" /> Quy trình nhớ Dấu chân từng tháng:
                </p>
                <p>• <b>Chưa ghi Có</b>: Hiện các hộ khớp chuẩn nhưng App chưa thu → bấm <b>THU ĐỦ</b> hoặc <b>SỬA</b>.</p>
                <p>• <b>Đã có App</b>: Tự động đối chiếu khách đã thu &amp; cho khóa nhanh.</p>
                <p>• <b>Gắn Dấu chân</b>: Khách chưa rõ tên → gắn 1 lần, các tháng sau tự khớp 100%.</p>
              </div>
            </div>
          ) : (
            <>
              {/* Thanh điều khiển siêu gọn 1 hàng */}
              <div className="bg-white border border-slate-200 rounded-2xl p-2.5 shadow-xs space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <button
                    type="button"
                    disabled={isLoading}
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black uppercase flex items-center gap-1.5 active:scale-95 min-w-0 max-w-full"
                  >
                    <FileSpreadsheet size={15} className="shrink-0" />
                    <span className="truncate">{isLoading ? 'Đang đọc...' : fileName}</span>
                  </button>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowDateControls(prev => !prev)}
                      className="px-2.5 py-1.5 bg-slate-100 text-slate-800 rounded-xl text-xs font-black flex items-center gap-1"
                    >
                      <Calendar size={14} className="text-emerald-600" />
                      <span>Ngày</span>
                      {showDateControls ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                    </button>

                    <button
                      type="button"
                      onClick={() => setHidePreviouslyReconciled(!hidePreviouslyReconciled)}
                      className={`px-2.5 py-1.5 rounded-xl text-xs font-black flex items-center gap-1 ${
                        hidePreviouslyReconciled
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {hidePreviouslyReconciled ? <EyeOff size={14} /> : <Eye size={14} />}
                      <span>Đã ẩn: {reconcileResult.previouslyReconciledCount}</span>
                    </button>
                  </div>
                </div>

                {showDateControls && (
                  <div className="pt-2 border-t border-slate-100 space-y-2">
                    <div className="flex gap-1.5 flex-wrap">
                      <button
                        type="button"
                        onClick={() => {
                          setDateFrom(parseResult.minDateISO);
                          setDateTo(parseResult.maxDateISO);
                        }}
                        className="px-3 py-1.5 rounded-lg text-xs font-black bg-emerald-50 text-emerald-800 border border-emerald-200"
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
                        className="px-3 py-1.5 rounded-lg text-xs font-black bg-slate-100 text-slate-800"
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
                        className="px-3 py-1.5 rounded-lg text-xs font-black bg-slate-100 text-slate-800"
                      >
                        7 ngày cuối
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="date"
                        value={dateFrom}
                        onChange={e => setDateFrom(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 text-sm font-bold text-slate-900 outline-none"
                      />
                      <input
                        type="date"
                        value={dateTo}
                        onChange={e => setDateTo(e.target.value)}
                        className="w-full bg-slate-50 border border-slate-300 rounded-xl px-2.5 py-2 text-sm font-bold text-slate-900 outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* 3 Tab lớn, rõ ràng */}
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setActiveTab('high_confidence')}
                  className={`py-2.5 px-2 rounded-2xl border-2 text-center transition-all ${
                    activeTab === 'high_confidence'
                      ? 'bg-rose-600 text-white border-rose-700 shadow-sm'
                      : 'bg-white text-slate-800 border-slate-200'
                  }`}
                >
                  <span className="block text-2xl font-black leading-none tabular-nums">{counts.high_confidence}</span>
                  <span className="text-xs font-black mt-1 block">Chưa ghi Có</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('matched_paid')}
                  className={`py-2.5 px-2 rounded-2xl border-2 text-center transition-all ${
                    activeTab === 'matched_paid'
                      ? 'bg-emerald-600 text-white border-emerald-700 shadow-sm'
                      : 'bg-white text-slate-800 border-slate-200'
                  }`}
                >
                  <span className="block text-2xl font-black leading-none tabular-nums">{counts.matched_paid}</span>
                  <span className="text-xs font-black mt-1 block">Đã có App</span>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('unmatched')}
                  className={`py-2.5 px-2 rounded-2xl border-2 text-center transition-all ${
                    activeTab === 'unmatched'
                      ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm'
                      : 'bg-white text-slate-800 border-slate-200'
                  }`}
                >
                  <span className="block text-2xl font-black leading-none tabular-nums">{counts.unmatched}</span>
                  <span className="text-xs font-black mt-1 block">Gắn Dấu chân</span>
                </button>
              </div>

              {/* Ô tìm kiếm to rõ */}
              <div className="relative">
                <Search size={17} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchTxText}
                  onChange={e => setSearchTxText(e.target.value)}
                  placeholder="Tìm Mã KH, Tên hoặc Số tiền..."
                  className="w-full bg-white border border-slate-300 rounded-xl pl-10 pr-10 py-2.5 text-sm font-bold text-slate-900 outline-none focus:border-emerald-600 shadow-xs"
                />
                {searchTxText && (
                  <button
                    type="button"
                    onClick={() => setSearchTxText('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-rose-600 p-1"
                  >
                    <X size={16} />
                  </button>
                )}
              </div>

              {/* Bộ lọc phụ cho Tab Chưa ghi Có */}
              {activeTab === 'high_confidence' && kindCounts.all > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap text-xs font-black">
                  <button
                    type="button"
                    onClick={() => setKindFilter('all')}
                    className={`px-3 py-1.5 rounded-lg border ${
                      kindFilter === 'all' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    Tất cả ({kindCounts.all})
                  </button>
                  <button
                    type="button"
                    onClick={() => setKindFilter('maKH')}
                    className={`px-3 py-1.5 rounded-lg border ${
                      kindFilter === 'maKH' ? 'bg-blue-600 text-white border-blue-700' : 'bg-white text-blue-800 border-blue-200'
                    }`}
                  >
                    Mã KH ({kindCounts.maKH})
                  </button>
                  <button
                    type="button"
                    onClick={() => setKindFilter('footprint')}
                    className={`px-3 py-1.5 rounded-lg border ${
                      kindFilter === 'footprint' ? 'bg-indigo-600 text-white border-indigo-700' : 'bg-white text-indigo-800 border-indigo-200'
                    }`}
                  >
                    Dấu chân ({kindCounts.footprint})
                  </button>
                  <button
                    type="button"
                    onClick={() => setKindFilter('name_phone')}
                    className={`px-3 py-1.5 rounded-lg border ${
                      kindFilter === 'name_phone' ? 'bg-emerald-600 text-white border-emerald-700' : 'bg-white text-emerald-800 border-emerald-200'
                    }`}
                  >
                    Tên / SĐT ({kindCounts.name_phone})
                  </button>
                </div>
              )}

              {/* Nút hành động hàng loạt gọn 1 dòng */}
              {activeTab === 'matched_paid' && counts.matched_paid > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    markSessionHidden(matchedPaidKeys);
                    onConfirmBatchChecked(matchedPaidKeys, dateTo || parseResult.maxDateISO);
                    showToast(`Đã khóa ${matchedPaidKeys.length} dòng Đã có App!`);
                  }}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 px-4 rounded-xl font-black uppercase text-sm flex items-center justify-center gap-2 active:scale-95 shadow-sm"
                >
                  <CheckCheck size={18} />
                  <span>Khóa toàn bộ {matchedPaidKeys.length} dòng đã có App</span>
                </button>
              )}

              {activeTab === 'unmatched' && counts.unmatched > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    markSessionHidden(unmatchedKeys);
                    onConfirmBatchChecked(unmatchedKeys, dateTo || parseResult.maxDateISO);
                    showToast(`Đã bỏ qua ${unmatchedKeys.length} dòng!`);
                  }}
                  className="w-full bg-slate-700 hover:bg-slate-800 text-white py-2.5 px-4 rounded-xl font-black uppercase text-xs flex items-center justify-center gap-1.5 active:scale-95"
                >
                  <Ban size={15} />
                  <span>Bỏ qua hết {unmatchedKeys.length} dòng chưa gắn</span>
                </button>
              )}

              {/* Danh sách giao dịch — Chữ to, ít chữ thừa, dễ quét mắt */}
              <div className="space-y-2.5">
                {displayedItems.length === 0 ? (
                  <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-1">
                    <p className="text-base font-black text-emerald-700">
                      {activeTab === 'high_confidence' && counts.high_confidence === 0
                        ? 'Không có khách hàng bị sót!'
                        : 'Danh sách trống'}
                    </p>
                    <p className="text-sm font-semibold text-slate-500">
                      {activeTab === 'high_confidence' && counts.high_confidence === 0
                        ? 'Chuyển sang tab "Gắn Dấu chân" để ghi nhớ thêm người chuyển hộ.'
                        : 'Thử đổi từ khóa tìm kiếm hoặc nạp file sao kê khác.'}
                    </p>
                  </div>
                ) : (
                  displayedItems.map(item => {
                    const { tx } = item;
                    const isExpanded = expandedDetailKeys.has(tx.txKey);
                    const shortMemo = formatShortBankDetail(tx.detail);
                    const activeEditDraft = editDraftByTx[tx.txKey];

                    // ================= TAB 2: ĐÃ CÓ APP (Siêu gọn, chữ to rõ) =================
                    if (item.category === 'matched_paid' && item.matchedPaidCandidate) {
                      const paidCand = item.matchedPaidCandidate;
                      const newFp = getCleanFootprintForCustomer(
                        tx.txKey,
                        tx.extractedPayer,
                        paidCand.name,
                        paidCand.footprints
                      );
                      return (
                        <div key={tx.txKey} className="bg-white border border-emerald-200 rounded-2xl p-3.5 shadow-xs space-y-2">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <p className="text-[17px] font-black text-slate-900 uppercase leading-snug">
                                <span className="text-emerald-700 mr-1.5">
                                  {paidCand.listType === 'list2' ? 'B2' : 'B1'}-{paidCand.maKH}
                                </span>
                                {paidCand.name}
                              </p>
                              <p className="text-[13px] font-bold text-emerald-800 mt-0.5">
                                {tx.dateStr} · {formatShortReason(paidCand.reasons)}
                              </p>
                            </div>
                            <span className="text-[19px] font-black text-emerald-700 shrink-0 tabular-nums">
                              +{formatCurrency(tx.credit)}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => toggleExpandDetail(tx.txKey)}
                            className="w-full text-left bg-slate-50 rounded-xl px-3 py-2 text-[13px] font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                          >
                            <p className={isExpanded ? 'break-words' : 'truncate'}>
                              {isExpanded ? tx.detail : shortMemo}
                            </p>
                          </button>

                          <div className="flex items-center justify-end gap-2 flex-wrap">
                            {newFp && (
                              <button
                                type="button"
                                onClick={() => {
                                  markSessionHidden([tx.txKey]);
                                  onApproveCustomerPayment(paidCand.id, paidCand.paid, newFp, tx.txKey, tx.dateISO);
                                }}
                                className="px-3 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black flex items-center gap-1.5 active:scale-95"
                              >
                                <Footprints size={14} />
                                <span>Lưu dấu "{newFp}"</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleSkip(tx)}
                              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-black uppercase active:scale-95"
                            >
                              Bỏ qua
                            </button>
                          </div>
                        </div>
                      );
                    }

                    // ================= TAB 1: CHƯA GHI CÓ (Ưu tiên cao nhất) =================
                    if (item.category === 'high_confidence') {
                      const topCand = item.candidates[0];
                      const cleanFp = getCleanFootprintForCustomer(
                        tx.txKey,
                        tx.extractedPayer,
                        topCand?.name,
                        topCand?.footprints
                      );

                      return (
                        <div key={tx.txKey} className="bg-white border-2 border-rose-300 rounded-2xl p-4 shadow-sm space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="min-w-0">
                              <span className="inline-block bg-rose-600 text-white text-xs font-black px-2 py-0.5 rounded-md uppercase mr-2">
                                Chưa ghi Có
                              </span>
                              <span className="text-sm font-bold text-slate-600">{tx.dateStr}</span>
                              {tx.extractedPayer && (
                                <p className="text-[14px] font-black text-indigo-800 uppercase mt-1 flex items-center gap-1.5">
                                  <Footprints size={15} className="shrink-0" />
                                  <span className="truncate">Người CK: {tx.extractedPayer}</span>
                                </p>
                              )}
                            </div>
                            <span className="text-xl font-black text-emerald-700 shrink-0 tabular-nums">
                              +{formatCurrency(tx.credit)}
                            </span>
                          </div>

                          <button
                            type="button"
                            onClick={() => toggleExpandDetail(tx.txKey)}
                            className="w-full text-left bg-slate-50 rounded-xl px-3 py-2 text-[13px] font-semibold text-slate-700"
                          >
                            <p className={isExpanded ? 'break-words' : 'line-clamp-2'}>
                              {isExpanded ? tx.detail : shortMemo}
                            </p>
                          </button>

                          {activeEditDraft ? (
                            renderEditPanel(tx, activeEditDraft)
                          ) : (
                            <>
                              {/* Ô Dấu chân nổi bật */}
                              <div className="flex items-center gap-2 bg-indigo-50 border border-indigo-200 rounded-xl px-3 py-2">
                                <Footprints size={16} className="text-indigo-600 shrink-0" />
                                <input
                                  type="text"
                                  value={cleanFp}
                                  onChange={e => setFootprintInputs(prev => ({ ...prev, [tx.txKey]: e.target.value }))}
                                  placeholder="Dấu chân (trùng tên KH thì để trống)"
                                  className="flex-1 min-w-0 bg-transparent text-sm font-black text-indigo-950 uppercase outline-none placeholder:normal-case placeholder:font-semibold placeholder:text-indigo-400"
                                />
                              </div>

                              <div className="space-y-2.5">
                                {item.candidates.map(cand => {
                                  const isExactAmount = Math.round(cand.balance) === tx.credit;
                                  const diffAmount = tx.credit - Math.round(cand.balance);
                                  const fpForCand = getCleanFootprintForCustomer(
                                    tx.txKey,
                                    tx.extractedPayer,
                                    cand.name,
                                    cand.footprints
                                  );

                                  return (
                                    <div
                                      key={cand.id}
                                      className={`p-3.5 rounded-xl border space-y-2.5 ${
                                        isExactAmount ? 'bg-amber-50 border-amber-300' : 'bg-slate-50 border-slate-200'
                                      }`}
                                    >
                                      <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                          <p className="text-[17px] font-black text-slate-900 uppercase leading-snug">
                                            <span className="text-blue-700 mr-1.5">
                                              {cand.listType === 'list2' ? 'B2' : 'B1'}-{cand.maKH}
                                            </span>
                                            {cand.name}
                                          </p>
                                          <p className="text-[13px] font-bold text-slate-700 mt-0.5">
                                            {formatShortReason(cand.reasons)}
                                          </p>
                                        </div>

                                        <div className="text-right shrink-0">
                                          <span className="text-sm font-black text-rose-600 block tabular-nums">
                                            Nợ: {formatCurrency(cand.balance)}
                                          </span>
                                          <span className={`text-xs font-black block tabular-nums ${isExactAmount ? 'text-emerald-700' : 'text-amber-700'}`}>
                                            {isExactAmount
                                              ? 'Đúng tiền'
                                              : diffAmount > 0
                                                ? `Dư +${formatCurrency(diffAmount)}`
                                                : `Thiếu ${formatCurrency(Math.abs(diffAmount))}`}
                                          </span>
                                        </div>
                                      </div>

                                      <div className="flex gap-2">
                                        <button
                                          type="button"
                                          onClick={() => handleThuDu(tx, cand, fpForCand)}
                                          className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white py-2.5 px-3 rounded-xl font-black uppercase text-sm flex items-center justify-center gap-1.5 shadow-sm active:scale-95"
                                        >
                                          <CheckCheck size={17} />
                                          <span>THU ĐỦ</span>
                                        </button>

                                        <button
                                          type="button"
                                          onClick={() => openEditMode(tx, cand)}
                                          className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-black uppercase text-sm flex items-center gap-1 active:scale-95 shrink-0"
                                        >
                                          <Pencil size={15} />
                                          <span>SỬA</span>
                                        </button>

                                        <button
                                          type="button"
                                          onClick={() => handleSkip(tx)}
                                          className="px-3.5 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl font-black uppercase text-sm active:scale-95 shrink-0"
                                        >
                                          BỎ QUA
                                        </button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </>
                          )}
                        </div>
                      );
                    }

                    // ================= TAB 3: GẮN DẤU CHÂN (Tối giản, chữ to, 1 chạm gắn) =================
                    return (
                      <div key={tx.txKey} className="bg-white border border-slate-200 rounded-2xl p-3.5 shadow-xs space-y-2.5">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-[16px] font-black text-indigo-900 uppercase leading-snug flex items-center gap-1.5">
                              <Footprints size={16} className="text-indigo-600 shrink-0" />
                              <span className="truncate">{tx.extractedPayer || 'Chưa rõ người CK'}</span>
                            </p>
                            <p className="text-[13px] font-bold text-slate-600 mt-0.5">
                              {tx.dateStr}
                            </p>
                          </div>
                          <span className="text-[19px] font-black text-emerald-700 shrink-0 tabular-nums">
                            +{formatCurrency(tx.credit)}
                          </span>
                        </div>

                        <button
                          type="button"
                          onClick={() => toggleExpandDetail(tx.txKey)}
                          className="w-full text-left bg-slate-50 rounded-xl px-3 py-2 text-[13px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <p className={isExpanded ? 'break-words' : 'truncate'}>
                            {isExpanded ? tx.detail : shortMemo}
                          </p>
                        </button>

                        {activeEditDraft ? (
                          renderEditPanel(tx, activeEditDraft)
                        ) : (
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => openEditMode(tx)}
                              className="flex-1 bg-indigo-600 hover:bg-indigo-700 text-white py-2.5 px-3 rounded-xl font-black uppercase text-sm flex items-center justify-center gap-1.5 active:scale-95"
                            >
                              <Footprints size={16} />
                              <span>Gắn KH &amp; Lưu dấu</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSkip(tx)}
                              className="px-4 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl font-black uppercase text-sm active:scale-95 shrink-0"
                            >
                              Bỏ qua
                            </button>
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
    </div>
  );
};
