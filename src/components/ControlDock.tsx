import { useState } from 'react';
import {
  Building2,
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  EyeOff,
  List,
  Minus,
  Plus,
  RotateCcw,
  RotateCw,
  Trees,
  X,
} from 'lucide-react';
import {
  ANGLE_PRESETS,
  BuildingInfo,
  CameraPresetId,
  LANDMARK_PRESETS,
  PARK_PRESETS,
} from '../utils/campusModel';

interface ControlDockProps {
  activePreset: CameraPresetId | null;
  showNumbers: boolean;
  autoRotate: boolean;
  buildings: BuildingInfo[];
  selectedBuildingIndex: number | null;
  onSelectPreset: (presetId: CameraPresetId) => void;
  onSelectBuildingFromList: (building: BuildingInfo) => void;
  onToggleNumbers: () => void;
  onToggleAutoRotate: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onResetView: () => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

export function ControlDock({
  activePreset,
  showNumbers,
  autoRotate,
  buildings,
  selectedBuildingIndex,
  onSelectPreset,
  onSelectBuildingFromList,
  onToggleNumbers,
  onToggleAutoRotate,
  onZoomIn,
  onZoomOut,
  onResetView,
  isCollapsed,
  onToggleCollapse,
}: ControlDockProps) {
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [zoneTab, setZoneTab] = useState<'campus' | 'park'>('campus');
  const activeZone = zoneTab;

  return (
    <div
      className="fixed bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center pointer-events-none"
      style={{ width: 'min(960px, 95vw)' }}
    >
      {/* Building Directory Popover (All 18 Buildings) */}
      {!isCollapsed && directoryOpen && (
        <div
          role="region"
          aria-label="دليل مباني المجمع"
          className="pointer-events-auto mb-2 w-full max-w-[780px] rounded-2xl bg-[#14213d]/95 border border-[#f7f1e3]/20 shadow-2xl p-3"
        >
          <div className="flex items-center justify-between mb-2.5 px-1">
            <div className="flex items-center gap-2 text-sm font-bold text-[#f7f1e3]">
              <Building2 className="w-4 h-4 text-[#e9c46a]" />
              <span>دليل مباني المجمع ({buildings.length} مبنى)</span>
            </div>
            <button
              type="button"
              onClick={() => setDirectoryOpen(false)}
              aria-label="إغلاق دليل المباني"
              className="p-1.5 rounded-lg text-[#f7f1e3]/80 hover:text-[#f7f1e3] hover:bg-[#f7f1e3]/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-1.5 max-h-[210px] overflow-y-auto no-scrollbar">
            {buildings.map((b) => {
              const isSelected = selectedBuildingIndex === b.index;
              return (
                <button
                  key={b.number}
                  type="button"
                  onClick={() => {
                    onSelectBuildingFromList(b);
                    setDirectoryOpen(false);
                  }}
                  className={`flex items-center gap-2 text-right px-2.5 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-[#e9c46a] text-[#14213d] font-bold'
                      : 'bg-[#1d2e52] text-[#f7f1e3] hover:bg-[#273d6b]'
                  }`}
                >
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold shrink-0 ${
                      isSelected
                        ? 'bg-[#14213d] text-[#f7f1e3]'
                        : 'bg-[#14213d]/80 text-[#e9c46a]'
                    }`}
                  >
                    {b.number}
                  </span>
                  <span className="truncate">{b.shortName}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Collapse / Expand Handle */}
      <button
        type="button"
        onClick={onToggleCollapse}
        aria-expanded={!isCollapsed}
        aria-label={isCollapsed ? 'إظهار شريط التحكم' : 'إخفاء شريط التحكم'}
        className="pointer-events-auto mb-1.5 flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-[#14213d]/95 border border-[#f7f1e3]/20 text-[#f7f1e3] text-xs font-medium hover:bg-[#1e3159] shadow-lg transition-colors cursor-pointer"
      >
        {isCollapsed ? (
          <>
            <ChevronUp className="w-3.5 h-3.5 text-[#e9c46a]" />
            <span>إظهار التحكم</span>
          </>
        ) : (
          <>
            <ChevronDown className="w-3.5 h-3.5 text-[#e9c46a]" />
            <span>إخفاء التحكم</span>
          </>
        )}
      </button>

      {/* Main Collapsible Bottom Dock */}
      {!isCollapsed && (
        <nav
          aria-label="أدوات التحكم وزوايا الكاميرا"
          className="pointer-events-auto w-full rounded-2xl bg-[#14213d]/95 border border-[#f7f1e3]/20 shadow-2xl px-2.5 py-2 flex flex-col gap-2"
        >
          {/* Row 1: Zone Switcher (UEC Buildings vs Park & Sports Courts) + Presets */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <div
              role="group"
              aria-label="تبديل منطقة الخريطة"
              className="inline-flex items-center gap-1 bg-[#0f1930] p-0.5 rounded-xl border border-[#f7f1e3]/15 shrink-0"
            >
              <button
                type="button"
                onClick={() => setZoneTab('campus')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  activeZone === 'campus'
                    ? 'bg-[#e9c46a] text-[#14213d]'
                    : 'text-[#f7f1e3]/80 hover:text-[#f7f1e3]'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>المباني</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoneTab('park');
                  onSelectPreset('park-all');
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  activeZone === 'park'
                    ? 'bg-[#38754b] text-[#f7f1e3]'
                    : 'text-[#9ee0a4] hover:text-[#c7f0ca]'
                }`}
              >
                <Trees className="w-3.5 h-3.5" />
                <span>الحديقة</span>
              </button>
            </div>

            {activeZone === 'campus' ? (
              <>
                {LANDMARK_PRESETS.map((item) => {
                  const active = activePreset === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => onSelectPreset(item.id)}
                      className={`px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                        active
                          ? 'bg-[#e9c46a] text-[#14213d]'
                          : 'bg-[#f7f1e3] text-[#14213d] hover:bg-[#efe4ca]'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setDirectoryOpen((v) => !v)}
                  aria-expanded={directoryOpen}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors shrink-0 cursor-pointer border ${
                    directoryOpen
                      ? 'bg-[#e9c46a] text-[#14213d] border-[#e9c46a]'
                      : 'bg-[#1d2e52] text-[#f7f1e3] border-[#f7f1e3]/20 hover:bg-[#273d6b]'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                  <span>الكل (18)</span>
                </button>
              </>
            ) : (
              PARK_PRESETS.map((item) => {
                const active = activePreset === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectPreset(item.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#e9c46a] text-[#14213d]'
                        : 'bg-[#214231] text-[#e8f5e9] border border-[#8fd694]/25 hover:bg-[#2b5640]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })
            )}
          </div>

          {/* Row 2: Utility Toggles + Cardinal Angles */}
          <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-[#f7f1e3]/12 overflow-x-auto no-scrollbar">
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onToggleNumbers}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  showNumbers
                    ? 'bg-[#1d2e52] text-[#f7f1e3] hover:bg-[#273d6b]'
                    : 'bg-[#f7f1e3] text-[#14213d]'
                }`}
              >
                {showNumbers ? (
                  <EyeOff className="w-3.5 h-3.5" />
                ) : (
                  <Eye className="w-3.5 h-3.5" />
                )}
                <span>{showNumbers ? 'إخفاء الأرقام' : 'إظهار الأرقام'}</span>
              </button>

              <button
                type="button"
                onClick={onToggleAutoRotate}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  autoRotate
                    ? 'bg-[#e9c46a] text-[#14213d]'
                    : 'bg-[#1d2e52] text-[#f7f1e3] hover:bg-[#273d6b]'
                }`}
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>{autoRotate ? 'وقّف اللف' : 'لف تلقائي'}</span>
              </button>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <span className="hidden sm:inline-flex items-center gap-1 text-[11px] font-semibold text-[#f7f1e3]/70 px-1 shrink-0">
                <Compass className="w-3.5 h-3.5" />
                الزوايا
              </span>
              {ANGLE_PRESETS.map((item) => {
                const active = activePreset === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onSelectPreset(item.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#e9c46a] text-[#14213d] font-bold'
                        : 'bg-[#1d2e52] text-[#f7f1e3] hover:bg-[#273d6b]'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}

              <div className="hidden sm:flex items-center gap-1 bg-[#0f1930] rounded-lg p-0.5 border border-[#f7f1e3]/10 mr-1">
                <button
                  type="button"
                  onClick={onZoomIn}
                  aria-label="تكبير"
                  title="تكبير"
                  className="p-1.5 rounded-md text-[#f7f1e3] hover:bg-[#1d2e52] transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onZoomOut}
                  aria-label="تصغير"
                  title="تصغير"
                  className="p-1.5 rounded-md text-[#f7f1e3] hover:bg-[#1d2e52] transition-colors cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={onResetView}
                  aria-label="إعادة ضبط المنظور"
                  title="إعادة ضبط المنظور (R)"
                  className="p-1.5 rounded-md text-[#f7f1e3] hover:bg-[#1d2e52] transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </nav>
      )}
    </div>
  );
}
