'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import styles from './page.module.css';

type PaperSize = 'a4-landscape' | 'a4-portrait';

export default function Home() {
  const router = useRouter();
  const [isCreating, setIsCreating] = useState(false);
  const [paperSize, setPaperSize] = useState<PaperSize>('a4-portrait');

  const handleCreateRoom = () => {
    setIsCreating(true);
    // ランダムなルームIDを生成（8文字の英数字）
    const roomId = Math.random().toString(36).substring(2, 10);
    router.push(`/rooms/${roomId}?paperSize=${paperSize}`);
  };

  return (
    <div className={styles.container}>
      <main className={styles.main}>
        <h1 className={styles.title}>Kakeru</h1>
        <p className={styles.subtitle}>オンライン学習支援・同期ホワイトボード</p>
        
        <div className={styles.paperSizeSelector}>
          <label className={styles.paperSizeLabel}>用紙サイズ</label>
          <div className={styles.paperSizeOptions}>
            <button
              className={`${styles.paperSizeButton} ${
                paperSize === 'a4-landscape' ? styles.paperSizeButtonActive : ''
              }`}
              onClick={() => setPaperSize('a4-landscape')}
            >
              A4 横向き
            </button>
            <button
              className={`${styles.paperSizeButton} ${
                paperSize === 'a4-portrait' ? styles.paperSizeButtonActive : ''
              }`}
              onClick={() => setPaperSize('a4-portrait')}
            >
              A4 縦向き
            </button>
          </div>
        </div>

        <button
          className={styles.createButton}
          onClick={handleCreateRoom}
          disabled={isCreating}
        >
          {isCreating ? '作成中...' : '部屋を作成'}
        </button>
        <p className={styles.description}>
          ワンクリックで新しい学習ルームを作成できます
        </p>
      </main>
    </div>
  );
}
