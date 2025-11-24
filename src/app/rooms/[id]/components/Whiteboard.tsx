"use client";

import { useEffect, useRef, useImperativeHandle, forwardRef } from "react";
import { Canvas, PencilBrush, IText } from "fabric";

type ToolType = "select" | "pencil" | "text" | "highlighter" | "eraser";

interface WhiteboardProps {
  tool: ToolType;
  pencilColor: string;
  highlighterColor: string;
  onToolChange?: (newTool: ToolType) => void;
  width?: number;
  height?: number;
}

export interface WhiteboardHandle {
  getCanvasDataURL: () => Promise<string | null>;
  saveCanvasState: () => string | null;
  loadCanvasState: (json: string) => Promise<void>;
  clearCanvas: () => void;
}

const Whiteboard = forwardRef<WhiteboardHandle, WhiteboardProps>(
  (
    { tool, pencilColor, highlighterColor, onToolChange, width, height },
    ref
  ) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const fabricCanvasRef = useRef<Canvas | null>(null);

    useEffect(() => {
      if (!canvasRef.current) return;

      // キャンバスサイズを決定（propsで指定されたサイズを使用、なければ親要素のサイズ）
      const canvasWidth =
        width || canvasRef.current.parentElement?.clientWidth || 800;
      const canvasHeight =
        height || canvasRef.current.parentElement?.clientHeight || 600;

      // Fabric.js v6のCanvasを初期化
      const canvas = new Canvas(canvasRef.current, {
        width: canvasWidth,
        height: canvasHeight,
        backgroundColor: "#ffffff",
        isDrawingMode: false,
        selection: true, // デフォルトで選択可能
      });

      fabricCanvasRef.current = canvas;

      // サイズが指定されている場合は固定サイズ、そうでない場合はリサイズ対応
      if (width && height) {
        // 固定サイズの場合はリサイズ処理をスキップ
      } else {
        // リサイズ対応
        const handleResize = () => {
          if (canvasRef.current?.parentElement) {
            const parent = canvasRef.current.parentElement;
            canvas.setDimensions({
              width: parent.clientWidth,
              height: parent.clientHeight,
            });
            canvas.requestRenderAll();
          }
        };

        window.addEventListener("resize", handleResize);
        handleResize();

        return () => {
          window.removeEventListener("resize", handleResize);
          // 安全にキャンバスを破棄
          try {
            if (canvas) {
              // すべてのオブジェクトをクリア
              canvas.clear();
              // イベントリスナーを削除
              canvas.off();
              // キャンバスを破棄
              canvas.dispose();
            }
          } catch (error) {
            console.error("Error disposing canvas:", error);
          }
          fabricCanvasRef.current = null;
        };
      }

      return () => {
        // 安全にキャンバスを破棄
        try {
          if (canvas) {
            // すべてのオブジェクトをクリア
            canvas.clear();
            // イベントリスナーを削除
            canvas.off();
            // キャンバスを破棄
            canvas.dispose();
          }
        } catch (error) {
          console.error("Error disposing canvas:", error);
        }
        fabricCanvasRef.current = null;
      };
    }, [width, height]);

    // ツール変更時の処理
    useEffect(() => {
      if (!fabricCanvasRef.current) return;

      const canvas = fabricCanvasRef.current;

      switch (tool) {
        case "select":
          // 選択ツール: オブジェクトを選択・移動できる
          canvas.isDrawingMode = false;
          canvas.selection = true;
          canvas.defaultCursor = "default";
          // すべてのオブジェクトを選択可能にする
          canvas.getObjects().forEach((obj) => {
            obj.selectable = true;
            obj.evented = true;
          });
          canvas.requestRenderAll();
          break;

        case "pencil":
          // ペンツール: PencilBrushを使用
          canvas.selection = false;
          const pencilBrush = new PencilBrush(canvas);
          pencilBrush.width = 3;
          pencilBrush.color = pencilColor;
          canvas.freeDrawingBrush = pencilBrush;
          canvas.isDrawingMode = true;
          canvas.defaultCursor = "crosshair";
          // 描画中はオブジェクトを選択不可にする
          canvas.getObjects().forEach((obj) => {
            obj.selectable = false;
          });
          break;

        case "highlighter":
          // マーカー（蛍光ペン）: 半透明のPencilBrush
          canvas.selection = false;
          const highlighterBrush = new PencilBrush(canvas);
          highlighterBrush.width = 15;
          highlighterBrush.color = highlighterColor;
          canvas.freeDrawingBrush = highlighterBrush;
          canvas.isDrawingMode = true;
          canvas.defaultCursor = "crosshair";
          // 描画中はオブジェクトを選択不可にする
          canvas.getObjects().forEach((obj) => {
            obj.selectable = false;
          });
          break;

        case "text":
          // テキストツール: 描画モードを無効にして、クリックでテキストを追加
          canvas.selection = false;
          canvas.isDrawingMode = false;
          canvas.defaultCursor = "text";
          canvas.getObjects().forEach((obj) => {
            obj.selectable = false;
          });
          break;

        case "eraser":
          // 消しゴム: ストローク消しゴム
          canvas.isDrawingMode = false;
          canvas.selection = false;
          canvas.defaultCursor = "not-allowed";
          // オブジェクトごとの操作を無効化（誤移動防止）
          canvas.getObjects().forEach((obj) => {
            obj.selectable = false;
            obj.evented = true; // イベントは受け取る
          });
          break;

        default:
          canvas.isDrawingMode = false;
          canvas.selection = true;
          canvas.defaultCursor = "default";
      }
    }, [tool, pencilColor, highlighterColor]);

    // テキストツール時のクリック処理
    useEffect(() => {
      if (!fabricCanvasRef.current || tool !== "text") return;

      const canvas = fabricCanvasRef.current;

      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const handleMouseDown = (e: any) => {
        // 既存のテキストオブジェクトをクリックした場合は編集モード（そのまま）
        if (e.target && e.target.type === "i-text") {
          return;
        }

        // 空の領域をクリックした場合のみ新しいテキストを追加
        if (!e.target && e.e) {
          const pointer = canvas.getPointer(e.e);
          const text = new IText("テキストを入力", {
            left: pointer.x,
            top: pointer.y,
            fontSize: 24,
            fontFamily: "Arial",
            fill: "#000000",
          });

          canvas.add(text);
          canvas.setActiveObject(text);
          text.enterEditing();
          text.selectAll();
          canvas.requestRenderAll();

          // テキスト作成した瞬間に選択モードに切り替え
          if (onToolChange) {
            onToolChange("select");
          }
        }
      };

      canvas.on("mouse:down", handleMouseDown);

      return () => {
        canvas.off("mouse:down", handleMouseDown);
      };
    }, [tool, onToolChange]);

    // 消しゴムツール時の処理
    useEffect(() => {
      if (!fabricCanvasRef.current) return;

      const canvas = fabricCanvasRef.current;
      const isEraserMode = tool === "eraser";

      // クリック/ドラッグされたオブジェクトを削除する関数
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const handleEraser = (opt: any) => {
        // 消しゴムモードかつ、ターゲットが存在する場合
        if (isEraserMode && opt.target) {
          // パスオブジェクト（描画されたストローク）とテキストオブジェクトを対象とする
          if (opt.target.type === "path" || opt.target.type === "i-text") {
            canvas.remove(opt.target); // 画面から削除
            canvas.requestRenderAll();
          }
        }
      };

      // イベント登録
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const handleMouseDown = (opt: any) => {
        handleEraser(opt);
      };

      // ドラッグ中も消したい場合（なぞって消す）
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const handleMouseMove = (opt: any) => {
        if (isEraserMode && opt.e && opt.e.buttons === 1) {
          // 左クリック押下中なら
          // ドラッグ中のターゲットを取得
          const target = canvas.findTarget(opt.e);
          if (target && (target.type === "path" || target.type === "i-text")) {
            handleEraser({ target });
          }
        }
      };

      canvas.on("mouse:down", handleMouseDown);
      canvas.on("mouse:move", handleMouseMove);

      return () => {
        canvas.off("mouse:down", handleMouseDown);
        canvas.off("mouse:move", handleMouseMove);
      };
    }, [tool]);

    // ref経由でキャンバスデータを取得できるようにする
    useImperativeHandle(ref, () => ({
      getCanvasDataURL: async () => {
        if (!fabricCanvasRef.current) return null;
        try {
          // Fabric.jsのキャンバスを画像データに変換
          const dataURL = fabricCanvasRef.current.toDataURL({
            format: "png",
            quality: 1.0,
            multiplier: 2, // 高画質化
          });
          return dataURL;
        } catch (error) {
          console.error("Failed to export canvas:", error);
          return null;
        }
      },
      saveCanvasState: () => {
        if (!fabricCanvasRef.current) return null;
        try {
          // キャンバスの状態をJSONとして取得
          return JSON.stringify(fabricCanvasRef.current.toJSON());
        } catch (error) {
          console.error("Failed to save canvas state:", error);
          return null;
        }
      },
      loadCanvasState: async (json: string) => {
        if (!fabricCanvasRef.current) return;
        try {
          // JSONからキャンバスの状態を復元
          await fabricCanvasRef.current.loadFromJSON(json, () => {
            fabricCanvasRef.current?.requestRenderAll();
          });
        } catch (error) {
          console.error("Failed to load canvas state:", error);
        }
      },
      clearCanvas: () => {
        if (!fabricCanvasRef.current) return;
        try {
          fabricCanvasRef.current.clear();
          fabricCanvasRef.current.backgroundColor = "#ffffff";
          fabricCanvasRef.current.requestRenderAll();
        } catch (error) {
          console.error("Failed to clear canvas:", error);
        }
      },
    }));

    return (
      <canvas
        ref={canvasRef}
        style={{
          width: width ? `${width}px` : "100%",
          height: height ? `${height}px` : "100%",
          display: "block",
        }}
      />
    );
  }
);

Whiteboard.displayName = "Whiteboard";

export default Whiteboard;
