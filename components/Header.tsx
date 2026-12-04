
import React, { useState, useEffect, useRef } from 'react';
import { Search, X, MessageCircle, CloudDownload, Settings, MessageSquareQuote, Loader2, ClipboardCheck, Mic, History, Save, Check, DollarSign, PenSquare, Bot, FileWarning, Landmark } from 'lucide-react';

interface HeaderProps {
  title: string;
  searchQuery: string;
  setSearchQuery: (val: string) => void;
  isSearchExpanded: boolean;
  setIsSearchExpanded: (val: boolean) => void;
  isSyncing: boolean;
  onSync: () => void;
  onSave: () => void;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  onShowAdd: () => void;
  onShowConfig: () => void;
  onShowMsgTemplate: () => void;
  onToggleZaloFilter: () => void;
  onlyNonZalo: boolean;
  onToggleUnpaidFilter: () => void;
  onlyUnpaid: boolean;
  onToggleUnrecordedFilter?: () => void;
  onlyUnrecorded?: boolean;
  lastSyncTime?: number;
  lastSyncAction?: 'upload' | 'download';
  onShowVerify: () => void;
  onShowGroups: () => void;
  onShowCutoffNotice?: () => void;
  onShowBankReconcile?: () => void;
}

export const Header: React.FC<HeaderProps> = ({ 
  title, searchQuery, setSearchQuery, isSearchExpanded, setIsSearchExpanded, isSyncing, onSync, onSave, syncStatus, onShowAdd, onShowConfig, onShowMsgTemplate, onlyNonZalo, onToggleZaloFilter, onlyUnpaid, onToggleUnpaidFilter, onToggleUnrecordedFilter, onlyUnrecorded, lastSyncTime, lastSyncAction, onShowVerify, onShowGroups, onShowCutoffNotice, onShowBankReconcile
}) => {
  const [history, setHistory] = useState<string[]>([]);
  const [showHistory, setShowHistory] = useState(false);
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  // Handle horizontal scrolling on PC with mouse wheel
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const handleWheel = (e: WheelEvent) => {
      if (e.deltaY !== 0) {
        e.preventDefault();
        el.scrollLeft += e.deltaY;
      }
    };
    el.addEventListener('wheel', handleWheel, { passive: false });
    return () => el.removeEventListener('wheel', handleWheel);
  }, []);

  // Load history from localStorage
  useEffect(() => {
    const saved = localStorage.getItem('water_search_history');
    if (saved) {
      setHistory(JSON.parse(saved));
    }
  }, []);

  // Save history to localStorage
  const saveHistory = (newHistory: string[]) => {
    setHistory(newHistory);
    localStorage.setItem('water_search_history', JSON.stringify(newHistory));
  };

  const addToHistory = (query: string) => {
    const q = query.trim();
    if (!q || q.length < 2) return;
    
    const filtered = history.filter(item => item !== q);
    const updated = [q, ...filtered].slice(0, 10); // Keep max 10 items
    saveHistory(updated);
  };

  const deleteHistoryItem = (e: React.MouseEvent, item: string) => {
    e.stopPropagation();
    const updated = history.filter(i => i !== item);
    saveHistory(updated);
  };

  const clearAllHistory = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm("Xóa tất cả lịch sử tìm kiếm?")) {
      saveHistory([]);
    }
  };

  const handleVoiceSearch = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitRecognition;
    if (!SpeechRecognition) {
      alert("Trình duyệt của bạn không hỗ trợ tìm kiếm giọng nói.");
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.lang = 'vi-VN';
    recognition.start();
    recognition.onresult = (event: any) => {
      const text = event.results[0][0].transcript;
      setSearchQuery(text);
      addToHistory(text);
    };
  };

  const handleInputChange = (val: string) => {
    setSearchQuery(val);
  };

  const handleInputBlur = () => {
    // Delay hiding to allow clicking on history items
    setTimeout(() => {
      setShowHistory(false);
      if (searchQuery.trim().length >= 2) {
        addToHistory(searchQuery);
      }
    }, 200);
  };

  return (
    <div className="shrink-0 z-[110] bg-white shadow-sm">
      <header className="p-4 pt-[calc(1rem+var(--sat))] flex justify-between items-center border-b relative z-[120] gap-1">
        <div className="flex flex-col ml-1">
          <h1 className="text-lg font-black text-blue-700 italic uppercase leading-none">{title}</h1>
          {typeof lastSyncTime === 'number' && lastSyncTime > 0 && !isNaN(lastSyncTime) && (
            <div className="flex items-center gap-1 mt-1">
              <div className={`w-1.5 h-1.5 rounded-full animate-pulse ${syncStatus === 'synced' ? 'bg-emerald-500' : 'bg-slate-300'}`}></div>
              <span className={`text-[11px] font-black uppercase tracking-tight transition-colors duration-500 ${syncStatus === 'synced' ? 'text-emerald-600 font-black scale-105 origin-left' : 'text-slate-500'}`}>
                Cloud: {(() => {
                  try {
                    const d = new Date(lastSyncTime);
                    if (isNaN(d.getTime())) return '---';
                    const dateStr = d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' });
                    const timeStr = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' });
                    return `${dateStr} ${timeStr}`;
                  } catch (e) {
                    return '---';
                  }
                })()}
              </span>
              {lastSyncAction === 'upload' && (
                <span className="text-rose-600 font-black text-[13px] select-none flex items-center leading-none" title="Lần cuối: TẢI LÊN (Upload) ↑">
                  <span className="animate-bounce">↑</span>
                </span>
              )}
              {lastSyncAction === 'download' && (
                <span className="text-blue-600 font-black text-[13px] select-none flex items-center leading-none" title="Lần cuối: TẢI XUỐNG (Download) ↓">
                  <span className="animate-bounce">↓</span>
                </span>
              )}
            </div>
          )}
        </div>
        <div className="flex items-center gap-1 min-w-0 flex-1 justify-end">
          {/* Always Keep Search magnifying glass fixed on the Top, outside scrollRef */}
          <button 
            onClick={() => setIsSearchExpanded(!isSearchExpanded)} 
            title="Tìm kiếm" 
            className={`p-2 rounded-lg transition-all active:scale-90 touch-manipulation shrink-0 ${isSearchExpanded ? 'bg-blue-600 text-white shadow-lg' : 'text-blue-700'}`}
          >
            <Search size={20}/>
          </button>

          {/* Subtle vertical divider */}
          <div className="h-5 w-[1px] bg-slate-200 shrink-0 mx-1"></div>

          {/* Scrollable icon list */}
          <div 
            ref={scrollRef}
            className="flex gap-1 items-center overflow-x-auto sm:overflow-visible sm:flex-wrap sm:justify-end no-scrollbar pr-1 max-w-[65%] xs:max-w-[70%] sm:max-w-none min-w-0"
          >
            <button onClick={onShowVerify} title="Kiểm tra" className="p-2 text-emerald-600 active:scale-90 touch-manipulation shrink-0"><ClipboardCheck size={20}/></button>
            <button onClick={onShowMsgTemplate} title="Mẫu tin" className="p-2 text-amber-600 active:scale-90 touch-manipulation shrink-0"><MessageSquareQuote size={20}/></button>
            <button onClick={onToggleZaloFilter} title="Lọc chưa Zalo" className={`p-2 rounded-lg transition-colors touch-manipulation shrink-0 ${onlyNonZalo ? 'text-blue-700 bg-blue-100' : 'text-slate-600'}`}><MessageCircle size={20}/></button>
            <button onClick={onToggleUnpaidFilter} title="Lọc chưa thu" className={`p-2 rounded-lg transition-colors touch-manipulation shrink-0 ${onlyUnpaid ? 'text-rose-600 bg-rose-100' : 'text-slate-600'}`}><DollarSign size={20}/></button>
            {onToggleUnrecordedFilter && (
              <button onClick={onToggleUnrecordedFilter} title="Lọc chưa ghi số" className={`p-2 rounded-lg transition-colors touch-manipulation shrink-0 ${onlyUnrecorded ? 'text-amber-600 bg-amber-100' : 'text-slate-600'}`}><PenSquare size={20}/></button>
            )}
            {onShowBankReconcile && (
              <button onClick={onShowBankReconcile} title="Tra soát sao kê VCB" className="p-2 text-emerald-700 active:scale-90 touch-manipulation shrink-0"><Landmark size={20}/></button>
            )}
            {onShowCutoffNotice && (
              <button onClick={onShowCutoffNotice} title="Giấy thông báo ngừng cấp nước" className="p-2 text-rose-600 active:scale-90 touch-manipulation shrink-0"><FileWarning size={20}/></button>
            )}
            <button 
              onClick={onSync} 
              title="Tải từ Cloud về" 
              disabled={isSyncing} 
              className="p-2 text-blue-700 active:scale-90 touch-manipulation shrink-0 relative flex items-center justify-center"
            >
              {isSyncing ? <Loader2 className="animate-spin" size={20}/> : <CloudDownload size={20}/>}
            </button>
            <button 
              onClick={onSave} 
              title="Lưu lên Cloud" 
              className="p-2 text-emerald-600 active:scale-90 touch-manipulation shrink-0 relative flex items-center justify-center"
            >
              <Save size={20}/>
              {syncStatus === 'syncing' && (
                <div className="absolute -top-1 -right-1 bg-blue-600 text-white rounded-full p-0.5 animate-spin shadow-md">
                  <Loader2 size={8} strokeWidth={3} />
                </div>
              )}
              {syncStatus === 'synced' && (
                <div className="absolute -top-1 -right-1 bg-emerald-500 text-white rounded-full p-0.5 shadow-md animate-in zoom-in duration-300">
                  <Check size={8} strokeWidth={4} />
                </div>
              )}
              {syncStatus === 'error' && (
                <div className="absolute -top-1 -right-1 bg-rose-500 text-white rounded-full p-0.5 shadow-md animate-bounce">
                  <X size={8} strokeWidth={4} />
                </div>
              )}
            </button>
            <button onClick={onShowConfig} title="Cấu hình" className="p-2 text-slate-700 active:scale-90 touch-manipulation shrink-0"><Settings size={20}/></button>
          </div>
        </div>
      </header>

      <div className={`overflow-hidden transition-all duration-300 ease-in-out ${isSearchExpanded ? 'max-h-[500px] opacity-100' : 'max-h-0 opacity-0'}`}>
        <div className="p-3 bg-slate-100/50 relative z-[115]">
          <div className="flex flex-col gap-2">
            <div className="relative flex items-center group">
              <input 
                className="w-full bg-white rounded-2xl py-3.5 pl-11 pr-24 shadow-md border-2 border-slate-200 focus:border-blue-500 outline-none text-[15px] font-bold text-slate-800 placeholder:text-slate-400" 
                placeholder="Tìm tên, Mã KH, điện thoại..." 
                value={searchQuery} 
                onFocus={() => {
                  setShowHistory(true);
                  setFocusedField('search');
                }}
                onBlur={(e) => {
                  handleInputBlur();
                  setFocusedField(null);
                }}
                onChange={e => handleInputChange(e.target.value)} 
                autoComplete="one-time-code"
                autoCorrect="off"
                spellCheck="false"
                readOnly={focusedField !== 'search'}
                onTouchStart={() => setFocusedField('search')}
                onMouseDown={() => setFocusedField('search')}
              />
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500" size={18} />
              <div className="absolute right-3 flex gap-1 items-center">
                {searchQuery && <button onClick={() => setSearchQuery('')} className="text-rose-500 bg-rose-50 p-1.5 rounded-lg active:scale-90"><X size={18} /></button>}
                <button onClick={handleVoiceSearch} className="text-blue-600 bg-blue-50 p-2 rounded-xl active:scale-90 border border-blue-100"><Mic size={20} /></button>
              </div>
            </div>

            {/* Search History - Now relative to push content */}
            {showHistory && history.length > 0 && (
              <div 
                ref={dropdownRef}
                className="bg-white rounded-2xl shadow-lg border border-slate-100 overflow-hidden animate-in slide-in-from-top-2 duration-200"
              >
                <div className="p-3 border-b bg-slate-50 flex justify-between items-center">
                  <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest flex items-center gap-1">
                    <History size={12}/> Lịch sử tìm kiếm
                  </span>
                  <button 
                    onMouseDown={(e) => clearAllHistory(e)}
                    className="text-[10px] font-bold text-rose-500 uppercase hover:underline"
                  >
                    Xóa hết
                  </button>
                </div>
                <div className="max-h-[200px] overflow-y-auto">
                  {history.slice(0, 2).map((item, idx) => (
                    <div 
                      key={idx}
                      onMouseDown={() => {
                        setSearchQuery(item);
                        setShowHistory(false);
                      }}
                      className="flex items-center justify-between p-3 hover:bg-blue-50 active:bg-blue-100 border-b border-slate-50 last:border-0 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <History size={14} className="text-slate-300 shrink-0" />
                        <span className="text-slate-700 font-bold truncate text-sm">{item}</span>
                      </div>
                      <button 
                        onMouseDown={(e) => deleteHistoryItem(e, item)}
                        className="p-1 text-slate-300 hover:text-rose-500 transition-colors"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
