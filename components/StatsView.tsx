
import React, { useMemo, useState } from 'react';
import { ChevronLeft, RefreshCcw, Download, Droplets, Calculator, CloudUpload, Landmark } from 'lucide-react';
import { Customer } from '../types';
import { formatCurrency, getMeterStatus } from '../utils';
import { AlertTriangle, Clock } from 'lucide-react';

interface StatsViewProps {
  customers: Customer[];
  activeTab: string;
  onBack: () => void;
  onClosePeriod: () => void;
  onBackupHistory?: () => void;
  onExport: (listType?: string) => void;
  onExportReserveFund?: (listType?: string) => void;
  onExportVat?: () => void;
  onSelectCustomer?: (id: string) => void;
  onShowBankReconcile?: () => void;
}

export const StatsView: React.FC<StatsViewProps> = ({ customers, activeTab, onBack, onClosePeriod, onBackupHistory, onExport, onExportReserveFund, onExportVat, onSelectCustomer, onShowBankReconcile }) => {
  const [masterMeter, setMasterMeter] = useState<string>('');
  const [compareMode, setCompareMode] = useState<'current' | 'all'>('all');

  const unrecordedList = useMemo(() => {
    return customers.filter(c => c.listType === activeTab && c.newIndex === 0);
  }, [customers, activeTab]);

  const stats = useMemo(() => {
    const list = customers.filter(c => c.listType === activeTab);
    const all = customers;
    return {
      total: list.length,
      done: list.filter(c => c.newIndex > 0).length,
      revenue: list.filter(c => !c.isSubMeter).reduce((sum, c) => sum + (c.amount || 0), 0),
      debt: list.filter(c => !c.isSubMeter).reduce((sum, c) => sum + (c.oldDebt || 0), 0),
      paid: list.filter(c => !c.isSubMeter).reduce((sum, c) => sum + (c.paid || 0), 0),
      balance: list.filter(c => !c.isSubMeter).reduce((sum, c) => sum + (c.balance || 0), 0),
      totalVolume: list.filter(c => !c.isSubMeter).reduce((sum, c) => sum + (c.volume || 0), 0),
      systemVolume: all.filter(c => !c.isSubMeter).reduce((sum, c) => sum + (c.volume || 0), 0),
      expiredMeters: list.filter(c => getMeterStatus(c.installDate).status === 'danger').length,
      warningMeters: list.filter(c => getMeterStatus(c.installDate).status === 'warning').length
    };
  }, [customers, activeTab]);

  const targetVolume = compareMode === 'all' ? stats.systemVolume : stats.totalVolume;
  const lossValue = masterMeter ? parseFloat(masterMeter) - targetVolume : 0;
  const lossPercent = masterMeter && parseFloat(masterMeter) > 0 ? (lossValue / parseFloat(masterMeter)) * 100 : 0;

  return (
    <div className="h-full bg-slate-50 flex flex-col p-3 pt-[calc(0.5rem+var(--sat))] animate-in slide-in-from-bottom duration-200 overflow-y-auto pb-32">
      <header className="flex items-center gap-2 mb-3 bg-white p-2.5 rounded-xl border shadow-sm sticky top-0 z-50">
        <button onClick={onBack} className="p-2 bg-slate-100 rounded-full text-slate-800 active:scale-90"><ChevronLeft size={22}/></button>
        <h1 className="text-base font-black uppercase italic text-slate-900 tracking-tight">Báo cáo {activeTab === 'list1' ? 'Bộ 01' : 'Bộ 02'}</h1>
      </header>

      <div className="grid grid-cols-2 gap-2 mb-3">
        <div className="bg-blue-700 p-3 rounded-2xl text-center shadow-md border-b-4 border-blue-900">
          <p className="text-[8px] uppercase font-black text-blue-100 mb-0.5 tracking-widest">Khách hàng</p>
          <p className="text-2xl font-black text-white">{stats.total}</p>
        </div>
        <div className="bg-emerald-600 p-3 rounded-2xl text-center shadow-md border-b-4 border-emerald-800">
          <p className="text-[8px] uppercase font-black text-emerald-100 mb-0.5 tracking-widest">Đã ghi số</p>
          <p className="text-2xl font-black text-white">{stats.done}</p>
        </div>
      </div>

      {/* Water Consumption Summary */}
      <div className="bg-indigo-600 p-4 rounded-[2rem] shadow-lg mb-3 border-b-4 border-indigo-800">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-white/20 rounded-xl text-white">
              <Droplets size={18} />
            </div>
            <p className="text-[10px] font-black text-indigo-100 uppercase tracking-widest">Sản lượng tiêu thụ (M3)</p>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-white/10 p-3 rounded-2xl border border-white/10">
            <p className="text-[8px] font-black text-indigo-200 uppercase mb-1">Bộ {activeTab === 'list1' ? '01' : '02'}</p>
            <p className="text-xl font-black text-white">{stats.totalVolume.toLocaleString()} <span className="text-[10px]">m³</span></p>
          </div>
          <div className="bg-white/20 p-3 rounded-2xl border border-white/20">
            <p className="text-[8px] font-black text-indigo-100 uppercase mb-1">Toàn hệ thống</p>
            <p className="text-xl font-black text-white">{stats.systemVolume.toLocaleString()} <span className="text-[10px]">m³</span></p>
          </div>
        </div>
      </div>

      <div className="bg-white border-2 border-slate-200 p-4 space-y-2.5 rounded-[2rem] shadow-sm mb-3">
        <div className="flex justify-between items-center">
          <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">Tiền nước kỳ này:</span>
          <span className="font-black text-slate-900 text-sm">{formatCurrency(stats.revenue)}</span>
        </div>
        <div className="flex justify-between items-center">
          <span className="text-[10px] font-black text-slate-500 uppercase tracking-wider">Nợ cũ tồn đọng:</span>
          <span className="font-black text-rose-600 text-sm">{formatCurrency(stats.debt)}</span>
        </div>
        <div className="h-px bg-slate-100 my-0.5"></div>
        <div className="flex justify-between items-center text-emerald-700">
          <span className="text-[11px] font-black uppercase tracking-widest italic">Tổng đã thu:</span>
          <span className="text-lg font-black">{formatCurrency(stats.paid)}</span>
        </div>
        <div className="flex justify-between items-center text-rose-700">
          <span className="text-[11px] font-black uppercase tracking-widest italic">Còn phải thu:</span>
          <span className="text-lg font-black tracking-tighter">{formatCurrency(stats.balance)}</span>
        </div>
      </div>

      {/* Water Loss Assessment */}
      <div className="bg-white border-2 border-slate-200 p-4 rounded-[2rem] shadow-sm mb-3">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-slate-100 text-slate-600 rounded-lg"><Calculator size={16}/></div>
            <p className="text-[10px] font-black text-slate-800 uppercase tracking-widest">Đánh giá thất thoát</p>
          </div>
          
          <div className="flex bg-slate-100 p-1 rounded-xl">
            <button 
              onClick={() => setCompareMode('all')}
              className={`px-3 py-1.5 rounded-lg text-[8px] font-black uppercase transition-all ${compareMode === 'all' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-400'}`}
            >Toàn bộ</button>
            <button 
              onClick={() => setCompareMode('current')}
              className={`px-3 py-1.5 rounded-lg text-[8px] font-black uppercase transition-all ${compareMode === 'current' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-400'}`}
            >Bộ {activeTab === 'list1' ? '01' : '02'}</button>
          </div>
        </div>
        
        <div className="space-y-3">
          <div>
            <label className="text-[9px] font-black text-slate-400 uppercase ml-2 mb-1 block">
              Số m³ trên đồng hồ tổng {compareMode === 'all' ? '(Cả 2 bộ)' : `(Chỉ bộ ${activeTab === 'list1' ? '01' : '02'})`}
            </label>
            <input 
              type="number" 
              value={masterMeter}
              onChange={(e) => setMasterMeter(e.target.value)}
              placeholder="Nhập số m³ đồng hồ tổng..."
              className="w-full bg-slate-50 border-2 border-slate-100 rounded-xl px-4 py-2.5 text-sm font-black focus:border-blue-500 outline-none transition-all"
            />
          </div>

          {masterMeter && (
            <div className={`p-4 rounded-2xl border-2 animate-in fade-in zoom-in duration-300 ${lossValue > 0 ? 'bg-rose-50 border-rose-100' : 'bg-emerald-50 border-emerald-100'}`}>
              <div className="flex justify-between items-center mb-1">
                <span className="text-[10px] font-black text-slate-500 uppercase">Lượng nước thất thoát:</span>
                <span className={`font-black text-base ${lossValue > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {lossValue.toLocaleString()} m³
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-[10px] font-black text-slate-500 uppercase">Tỷ lệ thất thoát:</span>
                <span className={`font-black text-base ${lossValue > 0 ? 'text-rose-600' : 'text-emerald-600'}`}>
                  {lossPercent.toFixed(1)}%
                </span>
              </div>
              <p className="text-[9px] text-slate-400 italic mt-2 text-center font-bold">
                {lossValue > 0 
                  ? `Hệ thống ${compareMode === 'all' ? 'tổng' : `bộ ${activeTab === 'list1' ? '01' : '02'}`} đang bị thất thoát. Cần kiểm tra rò rỉ.` 
                  : "Lượng nước tiêu thụ khớp hoặc cao hơn đồng hồ tổng."}
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Unrecorded Customers List */}
      {unrecordedList.length > 0 && (
        <div className="bg-amber-50 border-2 border-amber-200 p-4 rounded-[2rem] shadow-sm mb-3">
          <div className="flex items-center justify-between mb-2 pb-1 border-b border-amber-200">
            <p className="text-[10px] font-black text-amber-800 uppercase tracking-widest flex items-center gap-1.5">
              <AlertTriangle size={14} className="text-amber-600 animate-pulse"/> DANH SÁCH {unrecordedList.length} HỘ CHƯA GHI SỐ
            </p>
          </div>
          <div className="max-h-[160px] overflow-y-auto space-y-1.5 pr-1 no-scrollbar">
            {unrecordedList.map(c => (
              <div key={c.id} className="bg-white px-3 py-2 rounded-xl flex items-center justify-between border border-amber-100 shadow-xs">
                <div>
                  <div className="flex items-center gap-1.5">
                    <span className="bg-amber-100 text-amber-800 text-[9px] font-black px-1.5 py-0.5 rounded-md min-w-[28px] text-center">{c.maKH}</span>
                    <span className="text-[11px] font-black text-slate-800 uppercase truncate max-w-[120px]">{c.name}</span>
                  </div>
                  <p className="text-[9px] text-slate-500 font-bold mt-0.5">ĐC: {c.address || '---'}</p>
                </div>
                <button 
                  onClick={() => onSelectCustomer?.(c.id)}
                  className="bg-amber-600 text-white text-[9px] font-black px-2.5 py-1.5 rounded-lg uppercase shadow-xs active:scale-95"
                >
                  Ghi ngay
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Meter Replacement Summary */}
      <div className="bg-white border-2 border-slate-200 p-4 space-y-2 rounded-[2rem] shadow-sm mb-3">
        <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest italic mb-1">Theo dõi thay đồng hồ (60 tháng)</p>
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-rose-100 text-rose-600 rounded-lg"><AlertTriangle size={14}/></div>
            <span className="text-[10px] font-black text-slate-600 uppercase">Đã quá hạn thay:</span>
          </div>
          <span className="font-black text-rose-600 text-base">{stats.expiredMeters}</span>
        </div>
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-2">
            <div className="p-1.5 bg-amber-100 text-amber-600 rounded-lg"><Clock size={14}/></div>
            <span className="text-[10px] font-black text-slate-600 uppercase">Sắp đến hạn (≤ 6 th):</span>
          </div>
          <span className="font-black text-amber-600 text-base">{stats.warningMeters}</span>
        </div>
      </div>

      {/* Quỹ dự phòng rủi ro */}
      <div className="bg-emerald-50 border-2 border-emerald-200 p-4 rounded-[2rem] shadow-xs mb-3">
        <div className="flex items-center gap-2 mb-2 pb-1 border-b border-emerald-200">
          <Droplets size={16} className="text-emerald-600" />
          <p className="text-[10px] font-black text-emerald-800 uppercase tracking-widest">
            Quỹ dự phòng rủi ro (Giảm 1m³)
          </p>
        </div>
        <p className="text-[11px] text-slate-600 font-bold leading-relaxed mb-3">
          Giảm trừ 1m³/hộ để lập quỹ dự phòng rủi ro hao hụt (3 - 5% doanh thu). Số liệu trên App không đổi.
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => onExportReserveFund?.('list1')}
            className="bg-emerald-600 text-white py-2.5 px-2 rounded-xl font-black uppercase flex justify-center items-center gap-1 shadow-md active:scale-95 border-b-4 border-emerald-800 text-[9px] tracking-wider"
          >
            <Download size={14}/> Trích Quỹ Bộ 01
          </button>
          <button
            onClick={() => onExportReserveFund?.('list2')}
            className="bg-emerald-700 text-white py-2.5 px-2 rounded-xl font-black uppercase flex justify-center items-center gap-1 shadow-md active:scale-95 border-b-4 border-emerald-900 text-[9px] tracking-wider"
          >
            <Download size={14}/> Trích Quỹ Bộ 02
          </button>
        </div>
      </div>

      {/* Đăng ký nhận hóa đơn điện tử (VAT) */}
      <div className="bg-blue-50 border-2 border-blue-200 p-4 rounded-[2rem] shadow-xs mb-3">
        <div className="flex items-center gap-2 mb-2 pb-1 border-b border-blue-200">
          <Droplets size={16} className="text-blue-600" />
          <p className="text-[10px] font-black text-blue-800 uppercase tracking-widest">
            Hóa đơn điện tử (VAT)
          </p>
        </div>
        <p className="text-[11px] text-slate-600 font-bold leading-relaxed mb-3">
          Danh sách khách hàng đã đăng ký nhận hóa đơn điện tử để làm báo cáo xuất hóa đơn đầu kỳ.
        </p>
        <button
          onClick={() => {
            if (onExportVat) {
              onExportVat();
            }
          }}
          className="w-full bg-blue-600 hover:bg-blue-700 text-white py-3 px-4 rounded-xl font-black uppercase flex justify-center items-center gap-2 shadow-md active:scale-95 border-b-4 border-blue-800 text-[11px] tracking-wider"
        >
          <Download size={16}/> Xuất Excel ĐK VAT (Cả 2 Bộ)
        </button>
      </div>

      {/* Tra soát sao kê ngân hàng Vietcombank */}
      {onShowBankReconcile && (
        <div className="bg-emerald-50 border-2 border-emerald-200 p-4 rounded-[2rem] shadow-xs mb-3">
          <div className="flex items-center gap-2 mb-2 pb-1 border-b border-emerald-200">
            <Landmark size={16} className="text-emerald-700" />
            <p className="text-[10px] font-black text-emerald-900 uppercase tracking-widest">
              Tra soát sao kê Vietcombank (15 ngày)
            </p>
          </div>
          <p className="text-[11px] text-slate-600 font-bold leading-relaxed mb-3">
            Nạp file Excel sao kê VCB để tìm khách chuyển khoản quên báo Zalo, tự lọc chống trùng file 30 ngày &amp; lưu dấu chân nhiều người chuyển hộ.
          </p>
          <button
            onClick={onShowBankReconcile}
            className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-3 px-4 rounded-xl font-black uppercase flex justify-center items-center gap-2 shadow-md active:scale-95 border-b-4 border-emerald-800 text-[11px] tracking-wider"
          >
            <Landmark size={16} /> Mở Tra Soát Sao Kê VCB
          </button>
        </div>
      )}

      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2">
          <button 
            onClick={() => onExport('list1')} 
            className="bg-blue-700 text-white py-3.5 px-2 rounded-xl font-black uppercase flex justify-center items-center gap-1.5 shadow-md active:scale-95 border-b-4 border-blue-900 text-[11px] tracking-wider"
          >
            <Download size={16}/> Xuất Excel Bộ 01
          </button>
          <button 
            onClick={() => onExport('list2')} 
            className="bg-indigo-700 text-white py-3.5 px-2 rounded-xl font-black uppercase flex justify-center items-center gap-1.5 shadow-md active:scale-95 border-b-4 border-indigo-900 text-[11px] tracking-wider"
          >
            <Download size={16}/> Xuất Excel Bộ 02
          </button>
        </div>

        {onBackupHistory && (
          <button 
            onClick={onBackupHistory} 
            className="w-full bg-teal-600 text-white py-3.5 rounded-xl font-black uppercase flex justify-center items-center gap-2 shadow-md active:scale-95 border-b-4 border-teal-800 text-xs tracking-wider"
          >
            <CloudUpload size={18}/> 1. Tạo Lịch Sử 2 Bộ Lên Google Sheets
          </button>
        )}

        <button 
          onClick={onClosePeriod} 
          className="w-full bg-amber-500 text-white py-4 rounded-xl font-black uppercase flex justify-center items-center gap-2 shadow-md active:scale-95 border-b-4 border-amber-700 text-xs tracking-widest"
        >
          <RefreshCcw size={18}/> 2. Chốt Kỳ & Mở Kỳ Mới (Tải cả 2 Bộ)
        </button>
      </div>
    </div>
  );
};
