
import React, { useState, useEffect } from 'react';
import { X, Save, UserPlus, PencilLine } from 'lucide-react';
import { SystemConfig, Customer } from '../types';

interface ModalsProps {
  view: string;
  setView: (v: string) => void;
  addCustomer: (data: any) => void;
  updateCustomer: (id: string, updates: Partial<Customer>) => void;
  onDelete: (id: string) => void;
  config: SystemConfig;
  setConfig: (c: SystemConfig) => void;
  selectedCustomer: Customer | null;
  suggestedMaKH: string;
}

export const Modals: React.FC<ModalsProps> = ({ view, setView, addCustomer, updateCustomer, onDelete, config, setConfig, selectedCustomer, suggestedMaKH }) => {
  const [formData, setFormData] = useState({ 
    name: '', address: '', phoneLandlord: '', phoneTenant: '', maKH: '', oldIndex: 0, oldDebt: 0, installDate: '', isSubMeter: false,
    vatTaxCode: '', vatEmail: '', vatCompanyName: '', isVatRegistered: false
  });
  const [focusedField, setFocusedField] = useState<string | null>(null);

  useEffect(() => {
    if (view === 'edit_customer' && selectedCustomer) {
      setFormData({
        name: selectedCustomer.name,
        address: selectedCustomer.address,
        phoneLandlord: selectedCustomer.phoneLandlord || '',
        phoneTenant: selectedCustomer.phoneTenant || selectedCustomer.phone || '',
        maKH: selectedCustomer.maKH || '',
        oldIndex: selectedCustomer.oldIndex,
        oldDebt: selectedCustomer.oldDebt,
        installDate: selectedCustomer.installDate || '',
        isSubMeter: selectedCustomer.isSubMeter || false,
        vatTaxCode: selectedCustomer.vatTaxCode || '',
        vatEmail: selectedCustomer.vatEmail || '',
        vatCompanyName: selectedCustomer.vatCompanyName || '',
        isVatRegistered: selectedCustomer.isVatRegistered || false
      });
    } else if (view === 'add_customer') {
      setFormData({ 
        name: '', 
        address: '', 
        phoneLandlord: '', 
        phoneTenant: '', 
        maKH: suggestedMaKH, 
        oldIndex: 0, 
        oldDebt: 0, 
        installDate: '', 
        isSubMeter: false,
        vatTaxCode: '',
        vatEmail: '',
        vatCompanyName: '',
        isVatRegistered: false
      });
    }
  }, [view, selectedCustomer, suggestedMaKH]);

  if (view === 'add_customer' || view === 'edit_customer') {
    const isEdit = view === 'edit_customer';
    return (
      <div className="fixed inset-0 bg-slate-900/90 backdrop-blur-sm z-[300] flex items-center justify-center p-4">
        <div className="bg-white w-full max-w-sm rounded-[2.8rem] p-7 shadow-2xl animate-in zoom-in-95 duration-200 border-4 border-slate-100">
          <header className="flex justify-between items-center mb-6">
            <h2 className="text-xl font-black uppercase italic text-blue-700 flex items-center gap-2">
              {isEdit ? <PencilLine size={24}/> : <UserPlus size={24}/>}
              {isEdit ? 'Sửa thông tin' : 'Thêm khách hàng'}
            </h2>
            <button onClick={() => setView(isEdit ? 'detail' : 'list')} className="p-2.5 bg-slate-100 rounded-full text-slate-600 active:scale-90"><X size={20}/></button>
          </header>
          
          <div className="space-y-4 max-h-[70vh] overflow-y-auto px-1">
            {/* TÊN KHÁCH HÀNG HIỂN THỊ TRỌN VẸN 1 DÒNG FULL-WIDTH */}
            <div>
              <label className="text-[10px] font-black uppercase text-slate-700 ml-1">Tên khách hàng</label>
              <input 
                className="w-full bg-slate-50 p-3.5 rounded-2xl border-2 border-slate-200 font-black text-slate-800 text-[16px]" 
                placeholder="Nhập tên..." 
                value={formData.name} 
                onChange={e => setFormData({...formData, name: e.target.value})} 
                autoComplete="one-time-code"
                autoCorrect="off"
                spellCheck="false"
                readOnly={focusedField !== 'name'}
                onFocus={() => setFocusedField('name')}
                onTouchStart={() => setFocusedField('name')}
                onMouseDown={() => setFocusedField('name')}
                onBlur={() => setFocusedField(null)}
              />
            </div>

            {/* CHIA HÀNG RA 1 BÊN LÀ MÃ KH, 1 BÊN LÀ ĐỊA CHỈ */}
            <div className="grid grid-cols-12 gap-3">
               <div className="col-span-5">
                  <label className="text-[10px] font-black uppercase text-slate-700 ml-1">Mã KH</label>
                  <input 
                    className="w-full bg-blue-50 py-3.5 px-2 rounded-2xl border-2 border-blue-200 font-black text-center text-blue-700 text-[15px]" 
                    value={formData.maKH} 
                    onChange={e => setFormData({...formData, maKH: e.target.value})} 
                    autoComplete="one-time-code"
                    autoCorrect="off"
                    spellCheck="false"
                    readOnly={focusedField !== 'maKH'}
                    onFocus={() => setFocusedField('maKH')}
                    onTouchStart={() => setFocusedField('maKH')}
                    onMouseDown={() => setFocusedField('maKH')}
                    onBlur={() => setFocusedField(null)}
                  />
               </div>
               <div className="col-span-7">
                  <label className="text-[10px] font-black uppercase text-slate-700 ml-1">Địa chỉ</label>
                  <input 
                    className="w-full bg-slate-50 p-3.5 rounded-2xl border-2 border-slate-200 font-bold text-slate-800 text-sm" 
                    placeholder="Địa chỉ..." 
                    value={formData.address} 
                    onChange={e => setFormData({...formData, address: e.target.value})} 
                    autoComplete="one-time-code"
                    autoCorrect="off"
                    spellCheck="false"
                    readOnly={focusedField !== 'address'}
                    onFocus={() => setFocusedField('address')}
                    onTouchStart={() => setFocusedField('address')}
                    onMouseDown={() => setFocusedField('address')}
                    onBlur={() => setFocusedField(null)}
                  />
               </div>
            </div>

             <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[10px] font-black uppercase text-blue-700 ml-1 italic">SĐT Khách thuê</label>
                <input 
                  className="w-full bg-blue-50 p-3.5 rounded-2xl border-2 border-blue-100 font-black text-blue-700" 
                  placeholder="09xxxx..." 
                  value={formData.phoneTenant} 
                  onChange={e => setFormData({...formData, phoneTenant: e.target.value})} 
                  autoComplete="one-time-code"
                  autoCorrect="off"
                  spellCheck="false"
                  readOnly={focusedField !== 'phoneTenant'}
                  onFocus={() => setFocusedField('phoneTenant')}
                  onTouchStart={() => setFocusedField('phoneTenant')}
                  onMouseDown={() => setFocusedField('phoneTenant')}
                  onBlur={() => setFocusedField(null)}
                />
              </div>
              <div>
                <label className="text-[10px] font-black uppercase text-slate-600 ml-1">SĐT Chủ nhà</label>
                <input 
                  className="w-full bg-slate-50 p-3.5 rounded-2xl border-2 border-slate-100 font-black text-slate-600" 
                  placeholder="09xxxx..." 
                  value={formData.phoneLandlord} 
                  onChange={e => setFormData({...formData, phoneLandlord: e.target.value})} 
                  autoComplete="one-time-code"
                  autoCorrect="off"
                  spellCheck="false"
                  readOnly={focusedField !== 'phoneLandlord'}
                  onFocus={() => setFocusedField('phoneLandlord')}
                  onTouchStart={() => setFocusedField('phoneLandlord')}
                  onMouseDown={() => setFocusedField('phoneLandlord')}
                  onBlur={() => setFocusedField(null)}
                />
              </div>
            </div>

             <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-[10px] font-black uppercase text-slate-700 ml-1">Số cũ (m3)</label>
                <input 
                  type="number" 
                  className="w-full bg-slate-50 p-3.5 rounded-2xl border-2 border-slate-200 font-black text-slate-800" 
                  value={formData.oldIndex} 
                  onChange={e => setFormData({...formData, oldIndex: parseFloat(e.target.value) || 0})} 
                  autoComplete="one-time-code"
                  autoCorrect="off"
                  spellCheck="false"
                  readOnly={focusedField !== 'oldIndex'}
                  onFocus={() => setFocusedField('oldIndex')}
                  onTouchStart={() => setFocusedField('oldIndex')}
                  onMouseDown={() => setFocusedField('oldIndex')}
                  onBlur={() => setFocusedField(null)}
                />
              </div>
              <div>
                <label className="text-[10px] font-black uppercase text-rose-600 ml-1">Nợ tồn (đ)</label>
                <input 
                  type="number" 
                  className="w-full bg-rose-50 p-3.5 rounded-2xl border-2 border-rose-100 font-black text-rose-600" 
                  value={formData.oldDebt} 
                  onChange={e => setFormData({...formData, oldDebt: parseFloat(e.target.value) || 0})} 
                  autoComplete="one-time-code"
                  autoCorrect="off"
                  spellCheck="false"
                  readOnly={focusedField !== 'oldDebt'}
                  onFocus={() => setFocusedField('oldDebt')}
                  onTouchStart={() => setFocusedField('oldDebt')}
                  onMouseDown={() => setFocusedField('oldDebt')}
                  onBlur={() => setFocusedField(null)}
                />
              </div>
            </div>

            {/* THẺ LƯU DỮ LIỆU KHÁCH ĐƯỢC ĐƯA LÊN TRÊN THẺ ĐỒNG HỒ PHỤ THEO YÊU CẦU CỦA USER */}
            <button 
              onClick={() => { 
                if (isEdit && selectedCustomer) {
                  updateCustomer(selectedCustomer.id, formData);
                  setView('detail'); // QUAY LẠI CHI TIẾT SAU KHI SỬA
                } else {
                  addCustomer(formData);
                  setView('list'); // VỀ DANH SÁCH NẾU THÊM MỚI
                }
              }} 
              className="w-full bg-blue-700 text-white py-4 rounded-[1.5rem] font-black uppercase shadow-lg mt-1.5 active:scale-95 border-b-4 border-blue-900"
            >
              Lưu dữ liệu khách
            </button>

            <div className="flex items-center gap-3 bg-purple-50 p-3.5 rounded-2xl border-2 border-purple-100 mt-2">
              <input 
                id="isSubMeter"
                type="checkbox" 
                className="w-5 h-5 accent-purple-700 cursor-pointer rounded-lg" 
                checked={formData.isSubMeter} 
                onChange={e => setFormData({...formData, isSubMeter: e.target.checked})} 
              />
              <label htmlFor="isSubMeter" className="text-xs font-black uppercase text-purple-700 cursor-pointer select-none">
                Đồng hồ phụ (Quản lý hộ, không cộng dồn)
              </label>
            </div>

            <div>
              <label className="text-[10px] font-black uppercase text-slate-700 ml-1">Tháng lắp đặt (Theo dõi 5 năm)</label>
              <input 
                type="month" 
                className="w-full bg-slate-50 p-3.5 rounded-2xl border-2 border-slate-200 font-black text-slate-800" 
                value={formData.installDate} 
                onChange={e => setFormData({...formData, installDate: e.target.value})} 
                autoComplete="one-time-code"
                autoCorrect="off"
                spellCheck="false"
              />
            </div>

            {/* THÔNG TIN HÓA ĐƠN ĐIỆN TỬ (VAT) */}
            <div className="bg-emerald-50/50 p-4 rounded-3xl border-2 border-emerald-100/80 space-y-3 mt-4">
              <div className="flex items-center gap-3">
                <input 
                  id="isVatRegistered"
                  type="checkbox" 
                  className="w-5 h-5 accent-emerald-600 cursor-pointer rounded-lg" 
                  checked={formData.isVatRegistered} 
                  onChange={e => setFormData({...formData, isVatRegistered: e.target.checked})} 
                />
                <label htmlFor="isVatRegistered" className="text-xs font-black uppercase text-emerald-800 cursor-pointer select-none">
                  Đăng ký nhận hóa đơn VAT
                </label>
              </div>

              {formData.isVatRegistered && (
                <div className="space-y-3 pt-2 border-t border-emerald-200/50 animate-in slide-in-from-top duration-150">
                  <div>
                    <label className="text-[10px] font-black uppercase text-emerald-800 ml-1">Mã số thuế (VAT)</label>
                    <input 
                      className="w-full bg-white p-3.5 rounded-2xl border-2 border-emerald-200 font-bold text-slate-800 text-sm" 
                      placeholder="Nhập mã số thuế..." 
                      value={formData.vatTaxCode} 
                      onChange={e => setFormData({...formData, vatTaxCode: e.target.value})}
                      autoComplete="one-time-code"
                      autoCorrect="off"
                      spellCheck="false"
                      readOnly={focusedField !== 'vatTaxCode'}
                      onFocus={() => setFocusedField('vatTaxCode')}
                      onTouchStart={() => setFocusedField('vatTaxCode')}
                      onMouseDown={() => setFocusedField('vatTaxCode')}
                      onBlur={() => setFocusedField(null)}
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase text-emerald-800 ml-1">Tên công ty / Hộ kinh doanh</label>
                    <input 
                      className="w-full bg-white p-3.5 rounded-2xl border-2 border-emerald-200 font-bold text-slate-800 text-sm" 
                      placeholder="Tên công ty nhận hóa đơn..." 
                      value={formData.vatCompanyName} 
                      onChange={e => setFormData({...formData, vatCompanyName: e.target.value})}
                      autoComplete="one-time-code"
                      autoCorrect="off"
                      spellCheck="false"
                      readOnly={focusedField !== 'vatCompanyName'}
                      onFocus={() => setFocusedField('vatCompanyName')}
                      onTouchStart={() => setFocusedField('vatCompanyName')}
                      onMouseDown={() => setFocusedField('vatCompanyName')}
                      onBlur={() => setFocusedField(null)}
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-black uppercase text-emerald-800 ml-1">Email nhận hóa đơn</label>
                    <input 
                      type="email"
                      className="w-full bg-white p-3.5 rounded-2xl border-2 border-emerald-200 font-bold text-slate-800 text-sm" 
                      placeholder="email@example.com..." 
                      value={formData.vatEmail} 
                      onChange={e => setFormData({...formData, vatEmail: e.target.value})}
                      autoComplete="one-time-code"
                      autoCorrect="off"
                      spellCheck="false"
                      readOnly={focusedField !== 'vatEmail'}
                      onFocus={() => setFocusedField('vatEmail')}
                      onTouchStart={() => setFocusedField('vatEmail')}
                      onMouseDown={() => setFocusedField('vatEmail')}
                      onBlur={() => setFocusedField(null)}
                    />
                  </div>
                </div>
              )}
            </div>

            {isEdit && selectedCustomer && (
              <button 
                onClick={() => {
                  onDelete(selectedCustomer.id);
                }}
                className="w-full bg-rose-50 text-rose-600 py-3 rounded-2xl font-black uppercase text-[11px] mt-2 active:scale-95 border-2 border-rose-200 flex items-center justify-center gap-2"
              >
                Xóa khách hàng này
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (view === 'edit_msg') {
    const highlightPreset1 = `━━━━━━━━━━━━━━━\n🔴 LƯU Ý QUAN TRỌNG: SAU KHI THANH TOÁN, QUÝ KHÁCH VUI LÒNG GỬI ẢNH CHI TIẾT GIAO DỊCH QUA ZALO ĐỂ EM ĐỐI SOÁT. CẢM ƠN! 📸\n━━━━━━━━━━━━━━━`;
    const highlightPreset2 = `⚠️ NHỚ GỬI ẢNH CHỤP GIAO DỊCH QUA ZALO SAU KHI CHUYỂN KHOẢN ĐỂ EM XÁC NHẬN ĐÃ ĐÓNG TIỀN NHÉ! 📸🙏\n───────────────`;

    const handleFrameCurrentText = () => {
      const cleaned = (config.globalMessage || '')
        .replace(/[━─═]+/g, '')
        .replace(/^[🔴⚠️📸📌👉\s]+/u, '')
        .replace(/[📸🙏\s]+$/u, '')
        .trim();
      const baseText = cleaned || 'SAU KHI THANH TOÁN, QUÝ KHÁCH VUI LÒNG GỬI ẢNH CHI TIẾT GIAO DỊCH QUA ZALO ĐỂ EM ĐỐI SOÁT. CẢM ƠN!';
      setConfig({
        ...config,
        globalMessage: `━━━━━━━━━━━━━━━\n🔴 ${baseText.toUpperCase()} 📸\n━━━━━━━━━━━━━━━`
      });
    };

    return (
      <div className="fixed inset-0 bg-white z-[200] p-4 sm:p-6 pt-[calc(1rem+var(--sat))] flex flex-col animate-in slide-in-from-bottom overflow-hidden">
        <header className="flex justify-between items-center mb-3 shrink-0">
          <div>
            <h2 className="text-xl font-black uppercase italic text-amber-700">Sửa mẫu thông báo Zalo</h2>
            <p className="text-[11px] font-bold text-slate-500">
              Zalo không có in đậm (B) như Word — dùng <b>IN HOA + Icon đỏ + Khung</b> để khách không bỏ sót
            </p>
          </div>
          <button onClick={() => setView('list')} className="p-2.5 bg-slate-100 rounded-full text-slate-800 active:scale-90 shrink-0"><X size={22}/></button>
        </header>

        <div className="flex-1 overflow-y-auto space-y-3 pr-0.5 pb-4">
          {/* Nút 1-chạm làm nổi bật */}
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3 space-y-2">
            <p className="text-[10px] font-black uppercase text-amber-800 tracking-wider">
              ⚡ Chọn nhanh mẫu nổi bật 1-chạm:
            </p>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setConfig({ ...config, globalMessage: highlightPreset1 })}
                className="px-3 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-[11px] font-black uppercase active:scale-95 transition-all shadow-xs"
              >
                🔴 Khung Đỏ + In Hoa (Khuyên dùng)
              </button>
              <button
                type="button"
                onClick={() => setConfig({ ...config, globalMessage: highlightPreset2 })}
                className="px-3 py-2 bg-amber-500 hover:bg-amber-600 text-white rounded-xl text-[11px] font-black uppercase active:scale-95 transition-all shadow-xs"
              >
                ⚠️ Ngắn gọn Dễ đọc
              </button>
              <button
                type="button"
                onClick={handleFrameCurrentText}
                className="px-3 py-2 bg-white hover:bg-slate-50 text-slate-800 border border-amber-300 rounded-xl text-[11px] font-black uppercase active:scale-95 transition-all"
              >
                ✨ Đóng khung & IN HOA câu đang sửa
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-black text-slate-600 mb-1.5 uppercase tracking-wider ml-1">
              Nội dung lời nhắn (có thể sửa trực tiếp):
            </label>
            <textarea 
              rows={4}
              className="w-full bg-slate-50 p-4 rounded-2xl border-2 border-slate-200 font-bold text-slate-800 text-[15px] outline-none focus:border-amber-500 shadow-inner leading-relaxed" 
              value={config.globalMessage} 
              onChange={e => setConfig({...config, globalMessage: e.target.value})} 
              autoComplete="one-time-code"
              autoCorrect="off"
              spellCheck="false"
              readOnly={focusedField !== 'globalMessage'}
              onFocus={() => setFocusedField('globalMessage')}
              onTouchStart={() => setFocusedField('globalMessage')}
              onMouseDown={() => setFocusedField('globalMessage')}
              onBlur={() => setFocusedField(null)}
            />
          </div>

          {/* Xem trước thực tế trên Zalo */}
          <div className="space-y-1.5">
            <p className="text-[10px] font-black uppercase text-slate-500 tracking-wider ml-1">
              👀 Xem trước khi khách đọc trên Zalo:
            </p>
            <div className="bg-[#e5f1ff] border border-blue-200 rounded-2xl p-3.5 text-[12.5px] leading-relaxed text-slate-900 whitespace-pre-wrap font-sans shadow-xs">
              {`Tiền nước KỲ 11/2026_Ngày ghi chỉ số:5/12/2026.\nMÃ KH: 2011\nKH: NGUYỄN VĂN A\nSỐ: 973 - 970 = 3 m3 x 18.000 = 54.000\n\n${config.globalMessage.trim()}\n\n👉 THÔNG TIN CHUYỂN KHOẢN:\nNH: ${(config.bankId || 'VCB').toUpperCase()}\nSTK: ${config.accountNo || '1066386342'} (Bấm giữ để sao chép)`}
            </div>
          </div>
        </div>

        <button onClick={() => setView('list')} className="w-full bg-amber-500 text-white py-4 rounded-[1.5rem] font-black uppercase shadow-xl flex items-center justify-center gap-2 active:scale-95 border-b-4 border-amber-700 tracking-widest shrink-0 mt-2"><Save size={22} /> Lưu tin nhắn mẫu</button>
      </div>
    );
  }

  return null;
};
