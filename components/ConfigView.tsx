
import React, { useState } from 'react';
import { X, CloudUpload, FileSpreadsheet, Trash2, Globe } from 'lucide-react';
import { SystemConfig } from '../types';
import { parseSafe, copyToClipboard } from '../utils';
import { APPS_SCRIPT_V4_9 } from './ScriptContent';

interface ConfigViewProps {
  config: SystemConfig;
  setConfig: (c: SystemConfig) => void;
  onBack: () => void;
  onImport: () => void;
  onExport: () => void;
  onBackupCloud: () => void;
  onClear: () => void;
  onResetBank: () => void;
}

export const ConfigView: React.FC<ConfigViewProps> = ({ config, setConfig, onBack, onImport, onExport, onBackupCloud, onClear, onResetBank }) => {
  const [focusedField, setFocusedField] = useState<string | null>(null);
  return (
    <div className="h-full bg-slate-50 p-6 pt-[calc(1.5rem+var(--sat))] overflow-y-auto">
      <header className="flex justify-between items-center mb-8 bg-white/80 backdrop-blur-md p-4 rounded-3xl border shadow-sm sticky top-0 z-50">
        <h2 className="text-xl font-black uppercase italic text-slate-900 tracking-tight">Cấu hình hệ thống</h2>
        <button onClick={onBack} className="p-2.5 bg-slate-200 text-slate-800 rounded-full active:scale-90"><X size={22}/></button>
      </header>
      
      <div className="space-y-7 pb-32">
        {/* Phan quan ly file */}
        <div className="bg-white border-2 border-dashed border-blue-200 p-7 rounded-[2.5rem] grid grid-cols-2 gap-4 text-center shadow-md">
          <button onClick={onImport} className="bg-emerald-600 text-white p-5 rounded-2xl font-black uppercase flex flex-col items-center gap-2 active:scale-95 shadow-lg border-b-4 border-emerald-800"><CloudUpload size={26}/> Gộp File</button>
          <button onClick={onExport} className="bg-slate-800 text-white p-5 rounded-2xl font-black uppercase flex flex-col items-center gap-2 active:scale-95 shadow-lg border-b-4 border-slate-950"><FileSpreadsheet size={26}/> Sao lưu</button>
        </div>

        {/* Phan thong so co ban */}
        <div className="space-y-5">
          <div className="bg-white p-5 rounded-[2rem] border-2 border-slate-100 shadow-sm">
            <label className="text-[11px] font-black uppercase text-slate-800 ml-1 mb-2 block tracking-wider">Đơn giá nước (VNĐ/m3)</label>
            <input 
              className="w-full bg-blue-50 p-5 rounded-2xl text-3xl font-black text-blue-700 outline-none border-2 border-blue-100 focus:border-blue-500" 
              type="number" 
              value={config.waterRate} 
              onChange={e => setConfig({...config, waterRate: parseSafe(e.target.value)})} 
              autoComplete="one-time-code"
              autoCorrect="off"
              spellCheck="false"
              readOnly={focusedField !== 'waterRate'}
              onFocus={() => setFocusedField('waterRate')}
              onTouchStart={() => setFocusedField('waterRate')}
              onMouseDown={() => setFocusedField('waterRate')}
              onBlur={() => setFocusedField(null)}
            />
          </div>

          {/* Cloud Sync Links */}
          <div className="bg-white p-6 rounded-[2.5rem] border-2 border-blue-100 space-y-4 shadow-sm">
             <div className="flex items-center gap-3 mb-2 justify-center">
                <Globe size={18} className="text-blue-700" />
                <p className="text-[13px] font-black text-blue-800 uppercase tracking-widest">Đồng bộ Cloud (Script)</p>
             </div>
             <div className="space-y-1.5">
                <label className="text-[10px] font-black uppercase text-slate-700 ml-1">Link Script Duy Nhất</label>
                <input 
                  className="w-full bg-slate-50 p-4 border-2 border-slate-100 rounded-2xl text-[10px] font-mono font-bold text-blue-900" 
                  placeholder="https://script.google.com/..." 
                  value={config.sheetUrl} 
                  onChange={e => setConfig({...config, sheetUrl: e.target.value})} 
                  autoComplete="one-time-code"
                  autoCorrect="off"
                  spellCheck="false"
                  readOnly={focusedField !== 'sheetUrl'}
                  onFocus={() => setFocusedField('sheetUrl')}
                  onTouchStart={() => setFocusedField('sheetUrl')}
                  onMouseDown={() => setFocusedField('sheetUrl')}
                  onBlur={() => setFocusedField(null)}
                />
             </div>
             <button onClick={onBackupCloud} className="w-full bg-emerald-600 hover:bg-emerald-700 text-white py-4 rounded-2xl font-black uppercase flex items-center justify-center gap-2 active:scale-95 shadow-md border-b-4 border-emerald-800 mt-2">
                <CloudUpload size={20} /> Tải lên Cloud ⬆️
             </button>

             <div className="pt-2 border-t border-slate-100 space-y-2">
                <p className="text-[10px] text-slate-500 font-bold leading-relaxed">
                  💡 <b>ĐỒNG BỘ V4.9+ (TẢI SẴN m³ THÁNG TRƯỚC + CHÈN LỊCH SỬ KẾ CONFIG + TRA CỨU 3-12 THÁNG + VAT 22 CỘT):</b> Tự động tải sẵn số m³ tháng gần nhất của toàn bộ KH để hiển thị ngay trên Chi tiết KH (không cần bấm tải), xếp 2 Tab Lịch sử mới kế bên Tab <i>Config</i>, hỗ trợ tra cứu <b>3 - 12 tháng</b> và đủ 22 cột VAT.
                </p>
                <button 
                  onClick={async () => {
                    try {
                      await copyToClipboard(APPS_SCRIPT_V4_9);
                      alert("📋 Đã sao chép mã Google Apps Script V4.9+ thành công!\n\nHướng dẫn cập nhật giữ nguyên link cũ:\n1. Mở file Google Sheets > Tiện ích mở rộng (Extensions) > Apps Script.\n2. Chọn toàn bộ mã cũ (Ctrl+A) rồi dán đè mã này vào và bấm Save (Lưu).\n3. Bấm Triển khai (Deploy) > Quản lý bản triển khai (Manage deployments) > Bấm biểu tượng Bút chì (Edit) > Tại ô Phiên bản (Version) chọn 'Phiên bản mới' (New version) > Bấm Triển khai (Deploy).\n\n(Cách này giữ nguyên Link Script cũ, không cần dán lại trên App!)");
                    } catch (err) {
                      alert("Lỗi tải script: " + (err instanceof Error ? err.message : String(err)));
                    }
                  }} 
                  className="w-full bg-slate-100 text-slate-800 hover:bg-slate-200 py-3 rounded-xl text-[11px] font-black uppercase tracking-wider transition-all border border-slate-200 active:scale-95"
                >
                  📋 Copy mã Apps Script V4.9+ mới nhất
                </button>
             </div>
          </div>

          <div className="bg-white p-6 rounded-[2.5rem] border-2 border-slate-200 space-y-4 shadow-sm">
             <p className="text-[13px] font-black text-slate-900 uppercase text-center tracking-widest mb-2 italic">Tài khoản 1 (Thu chung)</p>
             <div className="space-y-3">
               <input 
                 className="w-full bg-slate-50 p-4 border-2 border-slate-100 rounded-2xl text-sm font-black text-slate-800" 
                 placeholder="Mã Ngân Hàng (vcb, bidv...)" 
                 value={config.bankId} 
                 onChange={e => setConfig({...config, bankId: e.target.value})} 
                 autoComplete="one-time-code"
                 autoCorrect="off"
                 spellCheck="false"
                 readOnly={focusedField !== 'bankId'}
                 onFocus={() => setFocusedField('bankId')}
                 onTouchStart={() => setFocusedField('bankId')}
                 onMouseDown={() => setFocusedField('bankId')}
                 onBlur={() => setFocusedField(null)}
               />
               <input 
                 className="w-full bg-slate-50 p-4 border-2 border-slate-100 rounded-2xl text-sm font-black text-slate-800" 
                 placeholder="Số Tài Khoản" 
                 value={config.accountNo} 
                 onChange={e => setConfig({...config, accountNo: e.target.value})} 
                 autoComplete="one-time-code"
                 autoCorrect="off"
                 spellCheck="false"
                 readOnly={focusedField !== 'accountNo'}
                 onFocus={() => setFocusedField('accountNo')}
                 onTouchStart={() => setFocusedField('accountNo')}
                 onMouseDown={() => setFocusedField('accountNo')}
                 onBlur={() => setFocusedField(null)}
               />
               <input 
                 className="w-full bg-slate-50 p-4 border-2 border-slate-100 rounded-2xl text-sm font-black text-slate-800" 
                 placeholder="Tên Tài Khoản (KHONG DAU)" 
                 value={config.accountName} 
                 onChange={e => setConfig({...config, accountName: e.target.value})} 
                 autoComplete="one-time-code"
                 autoCorrect="off"
                 spellCheck="false"
                 readOnly={focusedField !== 'accountName'}
                 onFocus={() => setFocusedField('accountName')}
                 onTouchStart={() => setFocusedField('accountName')}
                 onMouseDown={() => setFocusedField('accountName')}
                 onBlur={() => setFocusedField(null)}
               />
             </div>
          </div>

          <div className="bg-white p-6 rounded-[2.5rem] border-2 border-indigo-100 space-y-4 shadow-sm">
             <p className="text-[13px] font-black text-indigo-900 uppercase text-center tracking-widest mb-2 italic">Tài khoản 2 (Thu Nhóm - TK Cũ)</p>
             <div className="space-y-3">
               <input 
                 className="w-full bg-indigo-50/50 p-4 border-2 border-indigo-100 rounded-2xl text-sm font-black text-indigo-800" 
                 placeholder="Mã Ngân Hàng (agribank...)" 
                 value={config.groupBankId || ''} 
                 onChange={e => setConfig({...config, groupBankId: e.target.value})} 
                 autoComplete="one-time-code"
                 autoCorrect="off"
                 spellCheck="false"
                 readOnly={focusedField !== 'groupBankId'}
                 onFocus={() => setFocusedField('groupBankId')}
                 onTouchStart={() => setFocusedField('groupBankId')}
                 onMouseDown={() => setFocusedField('groupBankId')}
                 onBlur={() => setFocusedField(null)}
               />
               <input 
                 className="w-full bg-indigo-50/50 p-4 border-2 border-indigo-100 rounded-2xl text-sm font-black text-indigo-800" 
                 placeholder="Số Tài Khoản Nhóm" 
                 value={config.groupAccountNo || ''} 
                 onChange={e => setConfig({...config, groupAccountNo: e.target.value})} 
                 autoComplete="one-time-code"
                 autoCorrect="off"
                 spellCheck="false"
                 readOnly={focusedField !== 'groupAccountNo'}
                 onFocus={() => setFocusedField('groupAccountNo')}
                 onTouchStart={() => setFocusedField('groupAccountNo')}
                 onMouseDown={() => setFocusedField('groupAccountNo')}
                 onBlur={() => setFocusedField(null)}
               />
               <input 
                 className="w-full bg-indigo-50/50 p-4 border-2 border-indigo-100 rounded-2xl text-sm font-black text-indigo-800" 
                 placeholder="Tên Tài Khoản Nhóm (KHONG DAU)" 
                 value={config.groupAccountName || ''} 
                 onChange={e => setConfig({...config, groupAccountName: e.target.value})} 
                 autoComplete="one-time-code"
                 autoCorrect="off"
                 spellCheck="false"
                 readOnly={focusedField !== 'groupAccountName'}
                 onFocus={() => setFocusedField('groupAccountName')}
                 onTouchStart={() => setFocusedField('groupAccountName')}
                 onMouseDown={() => setFocusedField('groupAccountName')}
                 onBlur={() => setFocusedField(null)}
               />
             </div>
          </div>
          
          <button onClick={onResetBank} className="w-full py-3 text-[10px] font-black uppercase text-indigo-600 bg-indigo-50 rounded-xl border border-indigo-100 active:scale-95">
            Cài lại thông tin Ngân hàng mặc định
          </button>
        </div>

        <div className="space-y-3">
          <button onClick={onClear} className="w-full bg-rose-50 text-rose-700 py-4.5 rounded-2xl font-black uppercase border-2 border-rose-100 flex items-center justify-center gap-2 active:scale-95"><Trash2 size={20}/> Xóa tất cả dữ liệu</button>
          <button onClick={onBack} className="w-full bg-blue-700 text-white py-5 rounded-[1.8rem] font-black uppercase shadow-2xl active:scale-95 border-b-4 border-blue-900 tracking-widest">Lưu & Quay lại</button>
        </div>
      </div>
    </div>
  );
};
