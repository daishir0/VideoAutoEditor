# VideoAutoEditor

## Overview
VideoAutoEditor is a web-based application designed to automatically filter and organize large collections of videos and images for video production workflows. It scans folders recursively, identifies media files, applies intelligent filtering, and exports selected files as sequentially numbered files ready for use in video editing software.

**Key Features:**
- **Folder Scanning**: Recursively scans multiple folders for 50+ video and image formats (including HEIC and RAW files)
- **Capture Date Filtering**: Filter files by shooting date range with quick selection presets
- **Smart Auto-Filtering**:
  - **Video Photo Filter**: Automatically excludes photos taken during video recording
  - **Group Filter**: Groups photos taken within 3 seconds and selects representative images
- **Video Trimming**: Trim videos with a built-in player and keyboard shortcuts (fast processing without re-encoding)
- **Sequential Export**: Exports selected files with sequential numbering (00000001, 00000002, etc.) sorted by capture time
- **Statistics Dashboard**: Visual summary of scanned files (total count, size, date range)
- **Step-by-Step UI**: Intuitive 4-step workflow from scanning to export

## Installation

### Prerequisites
- **Python**: 3.8 or higher
- **Node.js**: 18.x or higher
- **FFmpeg**: Latest stable version

### Installing FFmpeg

#### Windows
1. Download from [FFmpeg official site](https://ffmpeg.org/download.html)
2. Extract the downloaded file
3. Add the folder containing `ffmpeg.exe` to your PATH environment variable

#### macOS
```bash
brew install ffmpeg
```

#### Linux
```bash
sudo apt-get install ffmpeg  # Ubuntu/Debian
sudo yum install ffmpeg      # CentOS/RHEL
```

### Setup Steps

1. **Clone the repository**
```bash
git clone https://github.com/daishir0/VideoAutoEditor
cd VideoAutoEditor
```

2. **Backend Setup**
```bash
cd backend

# Create Python virtual environment
python -m venv venv

# Activate virtual environment
# Windows:
venv\Scripts\activate
# macOS/Linux:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt
```

3. **Frontend Setup**
```bash
cd frontend

# Install dependencies
npm install
```

## Usage

### Starting the Application

#### Windows
```bash
service.bat start
```

#### macOS/Linux (Manual)

Terminal 1 - Backend:
```bash
cd backend
source venv/bin/activate
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Terminal 2 - Frontend:
```bash
cd frontend
npm run dev
```

### Access URLs
- **Frontend**: http://localhost:3000
- **Backend API**: http://localhost:8000
- **API Documentation**: http://localhost:8000/docs

### Workflow

1. **Folder Scanning**
   - Click "Scan Folders" button
   - Optionally set capture date range filter (From/To or quick presets)
   - System automatically detects media files and displays them in chronological order

2. **Apply Filters**
   - **Exclude Video Photos**: Automatically excludes photos taken during video recording
   - **Group Continuous Shots**: Groups photos taken within 3 seconds and selects only the first

3. **Manual Selection**
   - Use checkboxes to manually include/exclude files

4. **Video Trimming**
   - Click "Trim" button on video files
   - Set start/end points using the video player
   - Use keyboard shortcuts (←→ for 5-second skip, Space for play/pause)
   - Save trimming settings

5. **Export**
   - Enter export path (e.g., `C:\Users\user\export`)
   - Click "Export" button
   - Files are exported with sequential numbering (00000001.mp4, 00000002.jpg, etc.)
   - Real-time progress tracking

## Notes

- **Database**: Uses SQLite3 by default. To use PostgreSQL, create a `.env` file in the backend folder and set `DATABASE_URL`:
  ```env
  DATABASE_URL=postgresql://user:password@localhost/dbname
  ```

- **Supported Formats**:
  - Videos: MP4, MOV, AVI, MKV, WMV, FLV, WEBM, M4V, 3GP, etc.
  - Images: JPG, JPEG, PNG, HEIC, HEIF, BMP, GIF, TIFF, RAW (CR2, NEF, ARW, etc.)

- **Performance**: Video trimming uses FFmpeg's stream copy mode (`codec='copy'`) for fast processing without quality loss

- **Port Conflicts**: If ports 8000 (backend) or 3000 (frontend) are already in use, check and terminate conflicting processes:
  ```bash
  # Windows:
  netstat -ano | findstr :8000
  netstat -ano | findstr :3000

  # macOS/Linux:
  lsof -i :8000
  lsof -i :3000
  ```

## License
This project is licensed under the MIT License - see the LICENSE file for details.

---

# VideoAutoEditor

## 概要
VideoAutoEditorは、大量の動画・静止画ファイルから必要なファイルのみを自動的にフィルタリングし、動画制作ソフトへ渡すための連番ファイルとしてエクスポートするWebアプリケーションです。複数のフォルダを再帰的にスキャンし、メディアファイルを識別、インテリジェントなフィルタリングを適用し、選択したファイルを連番で出力します。

**主な機能:**
- **フォルダスキャン**: 複数フォルダを再帰的にスキャンし、50種類以上の動画・画像形式に対応（HEIC、RAWファイル含む）
- **撮影日時フィルタ**: 撮影日時の範囲でフィルタリング、クイック選択プリセット対応
- **スマート自動フィルタ**:
  - **動画内写真フィルタ**: 動画撮影中に撮影された写真を自動除外
  - **グループフィルタ**: 3秒以内の連続撮影写真をグループ化し、代表画像を自動選択
- **動画トリミング**: 内蔵プレイヤーとキーボードショートカットでトリミング（再エンコード不要の高速処理）
- **連番エクスポート**: 選択ファイルを撮影時刻順に連番付け（00000001, 00000002...）でエクスポート
- **統計ダッシュボード**: スキャン結果の視覚的なサマリー（総数、サイズ、撮影期間）
- **ステップバイステップUI**: スキャンからエクスポートまでの直感的な4ステップワークフロー

## インストール方法

### 必須ソフトウェア
- **Python**: 3.8以上
- **Node.js**: 18.x以上
- **FFmpeg**: 最新安定版

### FFmpegのインストール

#### Windows
1. [FFmpeg公式サイト](https://ffmpeg.org/download.html)からダウンロード
2. ダウンロードしたファイルを解凍
3. 環境変数PATHに`ffmpeg.exe`があるフォルダを追加

#### macOS
```bash
brew install ffmpeg
```

#### Linux
```bash
sudo apt-get install ffmpeg  # Ubuntu/Debian
sudo yum install ffmpeg      # CentOS/RHEL
```

### セットアップ手順

1. **リポジトリのクローン**
```bash
git clone https://github.com/daishir0/VideoAutoEditor
cd VideoAutoEditor
```

2. **バックエンドのセットアップ**
```bash
cd backend

# Python仮想環境の作成
python -m venv venv

# 仮想環境の有効化
# Windows:
venv\Scripts\activate
# macOS/Linux:
source venv/bin/activate

# 依存パッケージのインストール
pip install -r requirements.txt
```

3. **フロントエンドのセットアップ**
```bash
cd frontend

# 依存パッケージのインストール
npm install
```

## 使い方

### アプリケーションの起動

#### Windows
```bash
service.bat start
```

#### macOS/Linux（手動起動）

ターミナル1 - バックエンド:
```bash
cd backend
source venv/bin/activate
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

ターミナル2 - フロントエンド:
```bash
cd frontend
npm run dev
```

### アクセスURL
- **フロントエンド**: http://localhost:3000
- **バックエンドAPI**: http://localhost:8000
- **APIドキュメント**: http://localhost:8000/docs

### 使用手順

1. **フォルダスキャン**
   - 「フォルダをスキャン」ボタンをクリック
   - オプションで撮影日時範囲フィルタを設定（From/Toまたはクイックプリセット）
   - システムが自動的にメディアファイルを検出し、時系列で表示

2. **フィルタの適用**
   - **動画内写真を除外**: 動画撮影中に撮影された写真を自動除外
   - **連続撮影写真をグループ化**: 3秒以内に撮影された写真をグループ化し、最初の1枚のみ選択

3. **手動選択**
   - 各ファイルのチェックボックスで選択/除外を切り替え

4. **動画トリミング**
   - 動画ファイルの「トリミング」ボタンをクリック
   - ビデオプレイヤーで開始・終了位置を設定
   - キーボードショートカット使用（←→で5秒スキップ、スペースで再生/停止）
   - トリミング設定を保存

5. **エクスポート**
   - エクスポート先パスを入力（例: `C:\Users\user\export`）
   - 「エクスポート」ボタンをクリック
   - ファイルが連番（00000001.mp4, 00000002.jpg...）でエクスポートされます
   - リアルタイム進捗表示

## 注意点

- **データベース**: デフォルトでSQLite3を使用します。PostgreSQLに切り替える場合は、backendフォルダに`.env`ファイルを作成し、`DATABASE_URL`を設定してください:
  ```env
  DATABASE_URL=postgresql://user:password@localhost/dbname
  ```

- **対応フォーマット**:
  - 動画: MP4, MOV, AVI, MKV, WMV, FLV, WEBM, M4V, 3GP等
  - 画像: JPG, JPEG, PNG, HEIC, HEIF, BMP, GIF, TIFF, RAW（CR2, NEF, ARW等）

- **パフォーマンス**: 動画トリミングはFFmpegのストリームコピーモード（`codec='copy'`）を使用し、品質劣化なしで高速処理

- **ポート競合**: ポート8000（バックエンド）または3000（フロントエンド）が既に使用中の場合、競合するプロセスを確認して終了してください:
  ```bash
  # Windows:
  netstat -ano | findstr :8000
  netstat -ano | findstr :3000

  # macOS/Linux:
  lsof -i :8000
  lsof -i :3000
  ```

## ライセンス
このプロジェクトはMITライセンスの下でライセンスされています。詳細はLICENSEファイルを参照してください。
