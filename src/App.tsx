import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Focus, Layers, Loader2, RefreshCw, Trees, X } from 'lucide-react';
import {
  BuildingInfo,
  CAMPUS_HTML_ASSET_URL,
  CameraPresetId,
  CampusAssets,
  PARK_HTML_ASSET_URL,
  ParkAssets,
  getBuildingInfoList,
  parseCampusAssetsFromHtml,
  parseParkAssetsFromHtml,
} from './utils/campusModel';
import {
  CampusViewport,
  CampusViewportHandle,
} from './components/CampusViewport';
import { ControlDock } from './components/ControlDock';

export default function App() {
  const viewportRef = useRef<CampusViewportHandle | null>(null);
  const [assets, setAssets] = useState<CampusAssets | null>(null);
  const [parkAssets, setParkAssets] = useState<ParkAssets | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [sceneReady, setSceneReady] = useState(false);

  const [showNumbers, setShowNumbers] = useState(true);
  const [autoRotate, setAutoRotate] = useState(false);
  const [activePreset, setActivePreset] = useState<CameraPresetId | null>('overview');
  const [selectedBuildingIndex, setSelectedBuildingIndex] = useState<number | null>(null);
  const [selectedParkName, setSelectedParkName] = useState<string | null>(null);
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const loadCampusAssets = useCallback(async () => {
    setLoadError(null);
    setSceneReady(false);
    try {
      const [campusRes, parkRes] = await Promise.all([
        fetch(CAMPUS_HTML_ASSET_URL),
        fetch(PARK_HTML_ASSET_URL),
      ]);
      if (!campusRes.ok) {
        throw new Error(`تعذّر تحميل ملف المجمع (رمز ${campusRes.status}).`);
      }
      if (!parkRes.ok) {
        throw new Error(`تعذّر تحميل ملف الحديقة والملاعب (رمز ${parkRes.status}).`);
      }
      const [campusHtml, parkHtml] = await Promise.all([
        campusRes.text(),
        parkRes.text(),
      ]);
      const parsedCampus = parseCampusAssetsFromHtml(campusHtml);
      const parsedPark = parseParkAssetsFromHtml(parkHtml);
      setAssets(parsedCampus);
      setParkAssets(parsedPark);
    } catch (err) {
      setLoadError(
        err instanceof Error
          ? err.message
          : 'حدث خطأ غير متوقع أثناء فتح المجسم ثلاثي الأبعاد.',
      );
    }
  }, []);

  useEffect(() => {
    void loadCampusAssets();
  }, [loadCampusAssets]);

  const buildingList = useMemo<BuildingInfo[]>(
    () => (assets ? getBuildingInfoList(assets.buildings) : []),
    [assets],
  );

  const selectedBuilding =
    selectedBuildingIndex !== null ? buildingList[selectedBuildingIndex] ?? null : null;

  const handleSelectPreset = useCallback((presetId: CameraPresetId) => {
    setActivePreset(presetId);
    setAutoRotate(false);
    setSelectedParkName(null);
    viewportRef.current?.flyToPreset(presetId);

    if (presetId === 'building-b') setSelectedBuildingIndex(0);
    else if (presetId === 'building-c') setSelectedBuildingIndex(1);
    else if (
      presetId === 'd1-front' ||
      presetId === 'd1-back' ||
      presetId === 'd1-zone'
    )
      setSelectedBuildingIndex(2);
    else if (presetId === 'library') setSelectedBuildingIndex(3);
    else if (presetId === 'building-12') setSelectedBuildingIndex(11);
    else if (presetId === 'building-16') setSelectedBuildingIndex(15);
    else if (presetId === 'building-17') setSelectedBuildingIndex(16);
    else if (presetId.startsWith('park-')) {
      setSelectedBuildingIndex(null);
    }
  }, []);

  const handleSelectBuildingFromList = useCallback((building: BuildingInfo) => {
    setSelectedBuildingIndex(building.index);
    setSelectedParkName(null);
    setActivePreset(null);
    setAutoRotate(false);
    viewportRef.current?.focusBuilding(building);
  }, []);

  const handleResetView = useCallback(() => {
    setActivePreset('overview');
    setSelectedBuildingIndex(null);
    setSelectedParkName(null);
    setAutoRotate(false);
    viewportRef.current?.flyToPreset('overview');
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key === 'r' || e.key === 'R') {
        handleResetView();
      } else if (e.key === 'n' || e.key === 'N') {
        setShowNumbers((v) => !v);
      } else if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((v) => !v);
      } else if (e.key === 'Escape') {
        setSelectedBuildingIndex(null);
        setSelectedParkName(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleResetView]);

  return (
    <main
      dir="rtl"
      data-state={sceneReady ? 'ready' : loadError ? 'error' : 'loading'}
      className="relative w-screen h-screen overflow-hidden bg-[#14213d] text-[#f7f1e3]"
    >
      {/* Full-Viewport 3D Scene */}
      {assets && parkAssets && (
        <CampusViewport
          ref={viewportRef}
          assets={assets}
          parkAssets={parkAssets}
          showNumbers={showNumbers}
          autoRotate={autoRotate}
          selectedBuildingIndex={selectedBuildingIndex}
          onSelectBuilding={setSelectedBuildingIndex}
          onSelectParkItem={setSelectedParkName}
          onSceneReady={() => setSceneReady(true)}
        />
      )}

      {/* Top-Right Compact Title Badge & Selected Item Tag */}
      <header className="fixed top-3 right-3 z-20 flex flex-col items-start gap-2 pointer-events-none max-w-[calc(100vw-24px)]">
        <div className="pointer-events-auto flex items-center gap-2 sm:gap-2.5 px-3 sm:px-3.5 py-1.5 sm:py-2 rounded-2xl bg-[#14213d]/95 border border-[#f7f1e3]/20 shadow-lg">
          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-[#f7f1e3] text-[#14213d] flex items-center justify-center shrink-0">
            <Layers className="w-4 h-4" />
          </div>
          <div className="leading-tight">
            <h1 className="text-sm sm:text-base font-bold text-[#f7f1e3]">
              مجمع UEC والحديقة والملاعب
            </h1>
            <p className="text-[10px] sm:text-[11px] text-[#f7f1e3]/75">
              اسحب للتدوير • قرّب بالعجلة • اضغط على أي مبنى أو ملعب
            </p>
          </div>
        </div>

        {/* Selected UEC Building Inspector Tag */}
        {selectedBuilding && (
          <div
            role="status"
            aria-live="polite"
            data-testid="selected-building-tag"
            data-building-name={selectedBuilding.displayName}
            className="pointer-events-auto flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-[#f7f1e3] text-[#14213d] shadow-xl border border-[#14213d]/15"
          >
            <span className="w-7 h-7 rounded-full bg-[#14213d] text-[#f7f1e3] text-xs font-bold flex items-center justify-center shrink-0">
              {selectedBuilding.number}
            </span>
            <div className="leading-tight">
              <div dir="auto" className="text-sm font-bold text-right">
                {selectedBuilding.shortName}
              </div>
              <div className="text-[11px] text-[#14213d]/75">
                {selectedBuilding.category === 'garage'
                  ? 'جراج مغطى'
                  : selectedBuilding.category === 'service'
                    ? 'مبنى خدمات'
                    : 'مبنى رئيسي'}{' '}
                • ارتفاع {selectedBuilding.height + selectedBuilding.gable}م
              </div>
            </div>
            <div className="flex items-center gap-1 mr-1">
              <button
                type="button"
                onClick={() => viewportRef.current?.focusBuilding(selectedBuilding)}
                aria-label={`تقريب إلى ${selectedBuilding.displayName}`}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#14213d] text-[#f7f1e3] text-xs font-semibold hover:bg-[#1e3159] transition-colors cursor-pointer"
              >
                <Focus className="w-3.5 h-3.5" />
                <span>تقريب</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedBuildingIndex(null)}
                aria-label="إلغاء تحديد المبنى"
                className="p-1.5 rounded-xl text-[#14213d]/70 hover:text-[#14213d] hover:bg-[#14213d]/10 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Selected Park Element Inspector Tag */}
        {!selectedBuilding && selectedParkName && (
          <div
            role="status"
            aria-live="polite"
            data-testid="selected-park-tag"
            data-park-name={selectedParkName}
            className="pointer-events-auto flex items-center gap-2.5 px-3 py-2 rounded-2xl bg-[#f7f1e3] text-[#14213d] shadow-xl border border-[#2c5234]/25"
          >
            <span className="w-7 h-7 rounded-full bg-[#2c5234] text-[#f7f1e3] flex items-center justify-center shrink-0">
              <Trees className="w-3.5 h-3.5" />
            </span>
            <div className="leading-tight">
              <div className="text-sm font-bold text-right">
                {selectedParkName}
              </div>
              <div className="text-[11px] text-[#14213d]/75">
                منطقة الحديقة والملاعب
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSelectedParkName(null)}
              aria-label="إلغاء التحديد"
              className="p-1.5 rounded-xl text-[#14213d]/70 hover:text-[#14213d] hover:bg-[#14213d]/10 transition-colors cursor-pointer mr-1"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </header>

      {/* Bottom Collapsible Control Dock */}
      {assets && parkAssets && (
        <ControlDock
          activePreset={activePreset}
          showNumbers={showNumbers}
          autoRotate={autoRotate}
          buildings={buildingList}
          selectedBuildingIndex={selectedBuildingIndex}
          onSelectPreset={handleSelectPreset}
          onSelectBuildingFromList={handleSelectBuildingFromList}
          onToggleNumbers={() => setShowNumbers((v) => !v)}
          onToggleAutoRotate={() => setAutoRotate((v) => !v)}
          onZoomIn={() => viewportRef.current?.zoomBy(0.8)}
          onZoomOut={() => viewportRef.current?.zoomBy(1.25)}
          onResetView={handleResetView}
          isCollapsed={dockCollapsed}
          onToggleCollapse={() => setDockCollapsed((v) => !v)}
        />
      )}

      {/* Loading Overlay */}
      {!sceneReady && !loadError && (
        <div className="fixed inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-[#14213d]">
          <Loader2 className="w-8 h-8 text-[#e9c46a] animate-spin" />
          <p className="text-base font-semibold text-[#f7f1e3]">
            جاري تحميل المجمع والحديقة والملاعب ثلاثي الأبعاد…
          </p>
        </div>
      )}

      {/* Error Overlay */}
      {loadError && (
        <div className="fixed inset-0 z-30 flex flex-col items-center justify-center gap-4 bg-[#14213d] p-6 text-center">
          <p className="text-base font-semibold text-[#f7f1e3] max-w-md">
            {loadError}
          </p>
          <button
            type="button"
            onClick={() => void loadCampusAssets()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#f7f1e3] text-[#14213d] font-bold text-sm hover:bg-[#efe4ca] transition-colors cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            <span>إعادة المحاولة</span>
          </button>
        </div>
      )}
    </main>
  );
}
