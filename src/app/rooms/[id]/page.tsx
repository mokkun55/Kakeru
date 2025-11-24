"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useState, useEffect, useRef, useCallback } from "react";
import dynamic from "next/dynamic";
import {
  Pencil,
  Type,
  Highlighter,
  Eraser,
  ChevronLeft,
  ChevronRight,
  Palette,
  MousePointer2,
  Trash2,
  ZoomIn,
  ZoomOut,
  Maximize2,
} from "lucide-react";
import styles from "./room.module.css";

// WhiteboardHandleの型定義
interface WhiteboardHandle {
  getCanvasDataURL: () => Promise<string | null>;
  saveCanvasState: () => string | null;
  loadCanvasState: (json: string) => Promise<void>;
  clearCanvas: () => void;
}

// 用紙サイズの型定義
type PaperSize = "a4-landscape" | "a4-portrait";

// SSR対策: Whiteboardコンポーネントを動的インポート
const Whiteboard = dynamic(() => import("./components/Whiteboard"), {
  ssr: false,
});

export default function RoomPage() {
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const roomId = params.id as string;

  // URLパラメータから用紙サイズを取得（デフォルトは縦向き）
  const paperSizeParam = searchParams.get("paperSize");
  const paperSize: PaperSize =
    paperSizeParam === "a4-landscape" ? "a4-landscape" : "a4-portrait";

  // 用紙サイズに応じたキャンバスサイズを計算（A4のアスペクト比を維持）
  // A4サイズ: 横向き 297mm x 210mm, 縦向き 210mm x 297mm
  // 96dpiで計算: 1mm = 3.7795px
  const getCanvasSize = (size: PaperSize) => {
    const mmToPx = 3.7795; // 96dpiでの変換率
    const maxWidth = 1200; // 最大幅（px）

    if (size === "a4-landscape") {
      // 横向き: 297mm x 210mm
      const widthMm = 297;
      const heightMm = 210;
      const aspectRatio = widthMm / heightMm;
      const width = Math.min(maxWidth, widthMm * mmToPx);
      const height = width / aspectRatio;
      return { width, height };
    } else {
      // 縦向き: 210mm x 297mm
      const widthMm = 210;
      const heightMm = 297;
      const aspectRatio = widthMm / heightMm;
      const width = Math.min(maxWidth, widthMm * mmToPx);
      const height = width / aspectRatio;
      return { width, height };
    }
  };

  const canvasSize = getCanvasSize(paperSize);
  const [nickname, setNickname] = useState("");
  const [isEntered, setIsEntered] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  // ページごとのキャンバス状態を保存（ページ番号をキーとして使用）
  const [pageCanvasStates, setPageCanvasStates] = useState<
    Record<number, string>
  >({});
  const [sidebarText, setSidebarText] = useState("");
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState(300);
  const [isResizing, setIsResizing] = useState(false);
  const [selectedTool, setSelectedTool] = useState<
    "select" | "pencil" | "text" | "highlighter" | "eraser"
  >("select");
  const [pencilColor, setPencilColor] = useState("#000000");
  const [highlighterColor, setHighlighterColor] = useState(
    "rgba(255, 255, 0, 0.5)"
  );
  const [showColorPicker, setShowColorPicker] = useState(false);
  const [colorPickerType, setColorPickerType] = useState<
    "pencil" | "highlighter"
  >("pencil");
  const [showPdfMenu, setShowPdfMenu] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(100); // ズームレベル（%）

  // ペン用のプリセット色（ノートに使う色）
  const pencilColors = [
    { name: "黒", value: "#000000" },
    { name: "青", value: "#0066FF" },
    { name: "赤", value: "#FF0000" },
    { name: "緑", value: "#00AA00" },
    { name: "オレンジ", value: "#FF6600" },
    { name: "紫", value: "#9900FF" },
    { name: "ピンク", value: "#FF00AA" },
  ];

  // 蛍光ペン用のプリセット色
  const highlighterColors = [
    { name: "黄色", value: "rgba(255, 255, 0, 0.5)" },
    { name: "ピンク", value: "rgba(255, 0, 170, 0.5)" },
    { name: "青", value: "rgba(0, 102, 255, 0.5)" },
    { name: "緑", value: "rgba(0, 170, 0, 0.5)" },
    { name: "オレンジ", value: "rgba(255, 102, 0, 0.5)" },
  ];
  const sidebarRef = useRef<HTMLElement>(null);
  const canvasAreaRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const whiteboardRef = useRef<WhiteboardHandle>(null);

  const handleEnter = () => {
    if (nickname.trim()) {
      setIsEntered(true);
    }
  };

  const handleCopyUrl = () => {
    const url = window.location.href;
    navigator.clipboard.writeText(url);
    alert("URLをコピーしました");
  };

  const handleAddPage = async () => {
    // 現在のページの状態を保存
    if (whiteboardRef.current) {
      const currentState = whiteboardRef.current.saveCanvasState();
      if (currentState) {
        setPageCanvasStates((prev) => ({
          ...prev,
          [currentPage]: currentState,
        }));
      }
    }

    // 状態の保存を待つ
    await new Promise((resolve) => setTimeout(resolve, 50));

    const newPage = totalPages + 1;
    setTotalPages(newPage);
    setCurrentPage(newPage);
  };

  const handlePageChange = async (page: number) => {
    if (page < 1) {
      return;
    }

    // 現在のページの状態を保存
    if (whiteboardRef.current) {
      const currentState = whiteboardRef.current.saveCanvasState();
      if (currentState) {
        setPageCanvasStates((prev) => ({
          ...prev,
          [currentPage]: currentState,
        }));
      }
    }

    // 右側に新しいページが存在しない場合は作成
    if (page > totalPages) {
      setTotalPages(page);
    }

    // 新しいページに切り替え
    setCurrentPage(page);
  };

  // ページ変更時にキャンバスの状態を復元
  useEffect(() => {
    if (!isEntered || !whiteboardRef.current) return;

    const savedState = pageCanvasStates[currentPage];
    if (savedState) {
      // 保存された状態を復元
      whiteboardRef.current.loadCanvasState(savedState);
    } else {
      // 新しいページの場合はキャンバスをクリア
      whiteboardRef.current.clearCanvas();
    }
  }, [currentPage, isEntered, pageCanvasStates]);

  const handleToolChange = useCallback(
    (newTool: "select" | "pencil" | "text" | "highlighter" | "eraser") => {
      setSelectedTool(newTool);
    },
    []
  );

  const handleExportCurrentPage = async () => {
    try {
      // 動的インポート
      const jsPDF = (await import("jspdf")).default;

      // キャンバスの画像データを取得
      const canvasDataURL = await whiteboardRef.current?.getCanvasDataURL();
      if (!canvasDataURL) {
        alert("キャンバスのデータを取得できませんでした");
        return;
      }

      // 用紙サイズに応じてPDFを作成
      const orientation =
        paperSize === "a4-portrait" ? "portrait" : "landscape";
      const pdf = new jsPDF({
        orientation: orientation,
        unit: "mm",
        format: "a4",
      });

      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();

      // キャンバスを全幅で追加（メモ欄は含めない）
      pdf.addImage(canvasDataURL, "PNG", 0, 0, pdfWidth, pdfHeight);

      // PDFをダウンロード
      pdf.save(`kakeru-page-${currentPage}.pdf`);
      setShowPdfMenu(false);
    } catch (error) {
      console.error("Failed to export PDF:", error);
      alert("PDFのエクスポートに失敗しました");
    }
  };

  const handleExportAllPages = async () => {
    try {
      // 動的インポート
      const jsPDF = (await import("jspdf")).default;

      // 現在のページの状態を保存（状態を直接取得して使用）
      const currentPageState = whiteboardRef.current?.saveCanvasState() || null;
      const allPageStates: Record<number, string> = { ...pageCanvasStates };
      if (currentPageState) {
        allPageStates[currentPage] = currentPageState;
      }

      // 用紙サイズに応じてPDFを作成
      const orientation =
        paperSize === "a4-portrait" ? "portrait" : "landscape";
      const pdf = new jsPDF({
        orientation: orientation,
        unit: "mm",
        format: "a4",
      });

      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();

      // 各ページを順番にPDFに追加（1ページ目から順番に）
      for (let page = 1; page <= totalPages; page++) {
        // ページが1以外の場合は新しいページを追加
        if (page > 1) {
          pdf.addPage();
        }

        // ページの状態を復元
        const savedState = allPageStates[page];
        if (savedState && whiteboardRef.current) {
          await whiteboardRef.current.loadCanvasState(savedState);
          // レンダリング完了を待つ
          await new Promise((resolve) => setTimeout(resolve, 200));
        } else if (whiteboardRef.current) {
          whiteboardRef.current.clearCanvas();
          await new Promise((resolve) => setTimeout(resolve, 100));
        }

        // キャンバスの画像データを取得
        const canvasDataURL = await whiteboardRef.current?.getCanvasDataURL();
        if (canvasDataURL) {
          pdf.addImage(canvasDataURL, "PNG", 0, 0, pdfWidth, pdfHeight);
        }
      }

      // 現在のページの状態を復元
      if (currentPageState && whiteboardRef.current) {
        await whiteboardRef.current.loadCanvasState(currentPageState);
      } else if (whiteboardRef.current) {
        whiteboardRef.current.clearCanvas();
      }

      // 状態をstateに保存（次回のために）
      if (currentPageState) {
        setPageCanvasStates((prev) => ({
          ...prev,
          [currentPage]: currentPageState,
        }));
      }

      // PDFをダウンロード
      pdf.save(`kakeru-all-pages.pdf`);
      setShowPdfMenu(false);
    } catch (error) {
      console.error("Failed to export PDF:", error);
      alert("PDFのエクスポートに失敗しました");
    }
  };

  const handleClearPage = () => {
    if (
      !confirm(
        `ページ ${currentPage} の内容をすべて削除しますか？この操作は元に戻せません。`
      )
    ) {
      return;
    }

    // キャンバスをクリア
    if (whiteboardRef.current) {
      whiteboardRef.current.clearCanvas();
    }

    // ページの状態を削除
    setPageCanvasStates((prev) => {
      const newStates = { ...prev };
      delete newStates[currentPage];
      return newStates;
    });
  };

  const handleZoomIn = () => {
    setZoomLevel((prev) => Math.min(prev + 25, 500)); // 最大500%
  };

  const handleZoomOut = () => {
    setZoomLevel((prev) => Math.max(prev - 25, 25)); // 最小25%
  };

  const handleZoomReset = () => {
    setZoomLevel(100);
  };

  const handleResizeStart = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
  };

  useEffect(() => {
    const updateToolbarPosition = () => {
      if (!toolbarRef.current || !canvasAreaRef.current) return;
      const canvasArea = canvasAreaRef.current;
      const canvasRect = canvasArea.getBoundingClientRect();
      const canvasCenterX = canvasRect.left + canvasRect.width / 2;
      if (toolbarRef.current) {
        toolbarRef.current.style.left = `${canvasCenterX}px`;
        toolbarRef.current.style.transform = "translateX(-50%)";
      }
    };

    const handleResize = (e: MouseEvent) => {
      if (!isResizing) return;
      const newWidth = e.clientX;
      // 最小幅と最大幅を設定
      const minWidth = 200;
      const maxWidth = 600;
      if (newWidth >= minWidth && newWidth <= maxWidth) {
        setSidebarWidth(newWidth);
        // リサイズ中もツールバーの位置を更新
        requestAnimationFrame(updateToolbarPosition);
      }
    };

    const handleResizeEnd = () => {
      setIsResizing(false);
    };

    if (isResizing) {
      document.addEventListener("mousemove", handleResize);
      document.addEventListener("mouseup", handleResizeEnd);
      return () => {
        document.removeEventListener("mousemove", handleResize);
        document.removeEventListener("mouseup", handleResizeEnd);
      };
    }
  }, [isResizing]);

  // ツールバーの位置をホワイトボードエリアの中央に調整
  useEffect(() => {
    if (!isEntered) return;

    const updateToolbarPosition = () => {
      if (!toolbarRef.current || !canvasAreaRef.current) return;

      const canvasArea = canvasAreaRef.current;
      const canvasRect = canvasArea.getBoundingClientRect();

      // ホワイトボードエリアの中央X座標を計算
      const canvasCenterX = canvasRect.left + canvasRect.width / 2;

      // ツールバーの左端を中央に合わせる
      toolbarRef.current.style.left = `${canvasCenterX}px`;
      toolbarRef.current.style.transform = "translateX(-50%)";
    };

    // 初回レンダリング後とサイドバーの状態変更時に実行
    const timeoutId = setTimeout(updateToolbarPosition, 0);
    window.addEventListener("resize", updateToolbarPosition);

    return () => {
      clearTimeout(timeoutId);
      window.removeEventListener("resize", updateToolbarPosition);
    };
  }, [isSidebarOpen, sidebarWidth, isEntered]);

  // 色選択メニューの外側をクリックしたときに閉じる
  useEffect(() => {
    if (!showColorPicker) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest(`.${styles.colorPickerContainer}`)) {
        setShowColorPicker(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showColorPicker]);

  // PDFメニューの外側をクリックしたときに閉じる
  useEffect(() => {
    if (!showPdfMenu) return;

    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest(`.${styles.pdfMenuContainer}`)) {
        setShowPdfMenu(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [showPdfMenu]);

  // マウスホイールでのズーム
  useEffect(() => {
    if (!isEntered || !canvasAreaRef.current) return;

    const handleWheel = (e: WheelEvent) => {
      // Ctrlキー（MacではCmdキー）を押しながらホイールでズーム
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        if (e.deltaY < 0) {
          // 上にスクロール = ズームイン
          setZoomLevel((prev) => Math.min(prev + 25, 500));
        } else {
          // 下にスクロール = ズームアウト
          setZoomLevel((prev) => Math.max(prev - 25, 25));
        }
      }
    };

    const canvasArea = canvasAreaRef.current;
    canvasArea.addEventListener("wheel", handleWheel, { passive: false });

    return () => {
      canvasArea.removeEventListener("wheel", handleWheel);
    };
  }, [isEntered]);

  if (!isEntered) {
    return (
      <div className={styles.enterContainer}>
        <div className={styles.enterModal}>
          <h2>ルームに入室</h2>
          <p className={styles.roomId}>ルームID: {roomId}</p>
          <input
            type="text"
            placeholder="ニックネームを入力"
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleEnter()}
            className={styles.nicknameInput}
            autoFocus
          />
          <button onClick={handleEnter} className={styles.enterButton}>
            入室する
          </button>
          <button
            onClick={() => router.push("/")}
            className={styles.backButton}
          >
            戻る
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.roomContainer}>
      {/* ヘッダー */}
      <header className={styles.header}>
        <div className={styles.pageControls}>
          <button
            onClick={() => handlePageChange(currentPage - 1)}
            disabled={currentPage === 1}
            className={styles.pageButton}
          >
            &lt;
          </button>
          <span className={styles.pageInfo}>
            {currentPage} / {totalPages}
          </span>
          <button
            onClick={() => handlePageChange(currentPage + 1)}
            className={styles.pageButton}
          >
            &gt;
          </button>
          <button
            onClick={handleAddPage}
            className={styles.addPageButton}
            title="新しいページを追加"
          >
            +
          </button>
          <button
            onClick={handleClearPage}
            className={styles.clearPageButton}
            title="このページをクリア"
          >
            <Trash2 size={18} />
          </button>
        </div>
        <div className={styles.headerActions}>
          <div className={styles.zoomControls}>
            <button
              onClick={handleZoomOut}
              className={styles.zoomButton}
              title="ズームアウト"
            >
              <ZoomOut size={18} />
            </button>
            <span className={styles.zoomLevel}>{zoomLevel}%</span>
            <button
              onClick={handleZoomIn}
              className={styles.zoomButton}
              title="ズームイン"
            >
              <ZoomIn size={18} />
            </button>
            <button
              onClick={handleZoomReset}
              className={styles.zoomButton}
              title="ズームリセット"
            >
              <Maximize2 size={18} />
            </button>
          </div>
          <button onClick={handleCopyUrl} className={styles.actionButton}>
            URLをコピー
          </button>
          <div className={styles.pdfMenuContainer}>
            <button
              onClick={() => setShowPdfMenu(!showPdfMenu)}
              className={styles.actionButton}
            >
              PDF保存
            </button>
            {showPdfMenu && (
              <div className={styles.pdfMenu}>
                <button
                  onClick={handleExportCurrentPage}
                  className={styles.pdfMenuButton}
                >
                  このページのみ
                </button>
                <button
                  onClick={handleExportAllPages}
                  className={styles.pdfMenuButton}
                >
                  全ページ ({totalPages}ページ)
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* メインコンテンツ */}
      <div
        className={`${styles.mainContent} ${isResizing ? styles.resizing : ""}`}
      >
        {/* サイドバー */}
        {isSidebarOpen && (
          <aside
            ref={sidebarRef}
            className={styles.sidebar}
            style={{ width: `${sidebarWidth}px` }}
          >
            <div className={styles.sidebarHeader}>
              <h3 className={styles.sidebarTitle}>メモ</h3>
              <button
                onClick={() => setIsSidebarOpen(false)}
                className={styles.sidebarToggle}
                title="サイドバーを閉じる"
              >
                <ChevronLeft size={20} />
              </button>
            </div>
            <textarea
              value={sidebarText}
              onChange={(e) => setSidebarText(e.target.value)}
              placeholder="重要語句、公式、授業の目次などを記述..."
              className={styles.sidebarTextarea}
            />
            <div
              className={styles.resizeHandle}
              onMouseDown={handleResizeStart}
            />
          </aside>
        )}
        {!isSidebarOpen && (
          <button
            onClick={() => setIsSidebarOpen(true)}
            className={styles.sidebarClosedButton}
            title="サイドバーを開く"
          >
            <ChevronRight size={20} />
          </button>
        )}

        {/* キャンバスエリア */}
        <div ref={canvasAreaRef} className={styles.canvasArea}>
          <div
            className={styles.canvasWrapper}
            style={{
              transform: `scale(${zoomLevel / 100})`,
              transformOrigin: "center center",
            }}
          >
            <Whiteboard
              ref={whiteboardRef}
              tool={selectedTool}
              pencilColor={pencilColor}
              highlighterColor={highlighterColor}
              onToolChange={handleToolChange}
              width={canvasSize.width}
              height={canvasSize.height}
            />
          </div>
        </div>
      </div>

      {/* フローティングツールバー */}
      <div ref={toolbarRef} className={styles.toolbar}>
        <button
          className={`${styles.toolButton} ${
            selectedTool === "select" ? styles.toolButtonActive : ""
          }`}
          title="選択"
          onClick={() => setSelectedTool("select")}
        >
          <MousePointer2 size={24} />
        </button>
        <button
          className={`${styles.toolButton} ${
            selectedTool === "pencil" ? styles.toolButtonActive : ""
          }`}
          title="鉛筆"
          onClick={() => setSelectedTool("pencil")}
        >
          <Pencil size={24} />
        </button>
        <button
          className={`${styles.toolButton} ${
            selectedTool === "text" ? styles.toolButtonActive : ""
          }`}
          title="テキスト"
          onClick={() => setSelectedTool("text")}
        >
          <Type size={24} />
        </button>
        <button
          className={`${styles.toolButton} ${
            selectedTool === "highlighter" ? styles.toolButtonActive : ""
          }`}
          title="マーカー（蛍光ペン）"
          onClick={() => setSelectedTool("highlighter")}
        >
          <Highlighter size={24} />
        </button>
        <button
          className={`${styles.toolButton} ${
            selectedTool === "eraser" ? styles.toolButtonActive : ""
          }`}
          title="消しゴム"
          onClick={() => setSelectedTool("eraser")}
        >
          <Eraser size={24} />
        </button>
        {(selectedTool === "pencil" || selectedTool === "highlighter") && (
          <div className={styles.colorPickerContainer}>
            <button
              className={styles.toolButton}
              title="色を変更"
              onClick={() => {
                const type =
                  selectedTool === "pencil" ? "pencil" : "highlighter";
                setColorPickerType(type);
                setShowColorPicker(!showColorPicker);
              }}
            >
              <Palette size={24} />
            </button>
            {showColorPicker && (
              <div className={styles.colorPickerMenu}>
                <div className={styles.colorPickerTitle}>
                  {colorPickerType === "pencil" ? "ペンの色" : "マーカーの色"}
                </div>
                <div className={styles.colorGrid}>
                  {(colorPickerType === "pencil"
                    ? pencilColors
                    : highlighterColors
                  ).map((color) => (
                    <button
                      key={color.value}
                      className={`${styles.colorOption} ${
                        (colorPickerType === "pencil"
                          ? pencilColor
                          : highlighterColor) === color.value
                          ? styles.colorOptionActive
                          : ""
                      }`}
                      style={{ backgroundColor: color.value }}
                      title={color.name}
                      onClick={() => {
                        if (colorPickerType === "pencil") {
                          setPencilColor(color.value);
                        } else {
                          setHighlighterColor(color.value);
                        }
                        setShowColorPicker(false);
                      }}
                    />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
