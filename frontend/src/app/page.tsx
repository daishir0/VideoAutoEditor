'use client';

import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { api, MediaFile, ExportStatus, ScanStats } from '@/lib/api';

export default function Home() {
  const [currentStep, setCurrentStep] = useState(1);
  const [folders, setFolders] = useState<string[]>([]);
  const [folderInput, setFolderInput] = useState('');
  const [files, setFiles] = useState<MediaFile[]>([]);
  const [stats, setStats] = useState<ScanStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [videoFilter, setVideoFilter] = useState(false);
  const [groupFilter, setGroupFilter] = useState(false);
  const [groupThreshold, setGroupThreshold] = useState(10);
  const [sortOrder, setSortOrder] = useState<'capture_time' | 'filename' | 'manual'>('capture_time');
  const [exportPath, setExportPath] = useState('');
  const [exportStatus, setExportStatus] = useState<ExportStatus | null>(null);
  const [trimming, setTrimming] = useState<{ file: MediaFile; start: number; end: number } | null>(null);
  const [trimSettings, setTrimSettings] = useState<Map<number, { start: number; end: number }>>(new Map());
  const [imagePreview, setImagePreview] = useState<MediaFile | null>(null);
  const [hoverPreview, setHoverPreview] = useState<{ file: MediaFile; x: number; y: number } | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  // Date filter states
  const [enableDateFilter, setEnableDateFilter] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Ref for folder input
  const folderInputRef = useRef<HTMLInputElement>(null);

  const handleFolderSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = event.target.files;
    if (files && files.length > 0) {
      // Get the folder path from the first file
      const firstFile = files[0];
      // @ts-ignore - webkitRelativePath is a non-standard property
      const relativePath = firstFile.webkitRelativePath;
      if (relativePath) {
        // Extract folder path (remove filename)
        const pathParts = relativePath.split('/');
        const folderPath = pathParts.slice(0, -1).join('/');

        // For Windows, we need the full path
        // Note: In browser, we can't get the absolute path for security reasons
        // So we'll use the relative path as shown to user
        if (folderPath && !folders.includes(folderPath)) {
          setFolders([...folders, folderPath]);
        }
      }
    }
    // Reset input
    if (event.target) {
      event.target.value = '';
    }
  };

  const handleAddFolder = () => {
    if (folderInput && !folders.includes(folderInput)) {
      setFolders([...folders, folderInput]);
      setFolderInput('');
    }
  };

  const handleBrowseFolder = () => {
    folderInputRef.current?.click();
  };

  const handleRemoveFolder = (folder: string) => {
    setFolders(folders.filter(f => f !== folder));
  };

  const handleQuickDate = (type: 'today' | 'week' | 'month' | '7days' | '30days') => {
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

    setEnableDateFilter(true);

    switch (type) {
      case 'today':
        setDateFrom(formatDateForInput(today));
        setDateTo(formatDateForInput(new Date(today.getTime() + 24 * 60 * 60 * 1000)));
        break;
      case 'week':
        const weekStart = new Date(today);
        weekStart.setDate(today.getDate() - today.getDay());
        setDateFrom(formatDateForInput(weekStart));
        setDateTo(formatDateForInput(now));
        break;
      case 'month':
        const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
        setDateFrom(formatDateForInput(monthStart));
        setDateTo(formatDateForInput(now));
        break;
      case '7days':
        const days7 = new Date(today);
        days7.setDate(today.getDate() - 7);
        setDateFrom(formatDateForInput(days7));
        setDateTo(formatDateForInput(now));
        break;
      case '30days':
        const days30 = new Date(today);
        days30.setDate(today.getDate() - 30);
        setDateFrom(formatDateForInput(days30));
        setDateTo(formatDateForInput(now));
        break;
    }
  };

  const formatDateForInput = (date: Date) => {
    return date.toISOString().slice(0, 16);
  };

  const handleScan = async () => {
    if (folders.length === 0) {
      alert('フォルダを1つ以上追加してください');
      return;
    }

    // Validate date range
    if (enableDateFilter && dateFrom && dateTo) {
      if (new Date(dateFrom) > new Date(dateTo)) {
        alert('開始日時は終了日時より前である必要があります');
        return;
      }
    }

    setLoading(true);
    try {
      const response = await api.scanFolders(
        folders,
        enableDateFilter && dateFrom ? dateFrom : undefined,
        enableDateFilter && dateTo ? dateTo : undefined
      );

      // Ensure response has correct structure
      if (response && response.files && Array.isArray(response.files)) {
        setFiles(response.files);
        setStats(response.stats);
        setCurrentStep(2);
      } else {
        console.error('Invalid response format:', response);
        setFiles([]);
        setStats(null);
        alert('スキャン結果の形式が不正です');
      }
    } catch (error) {
      console.error('Scan error:', error);
      setFiles([]);
      setStats(null);
      alert('スキャンに失敗しました: ' + (error instanceof Error ? error.message : String(error)));
    } finally {
      setLoading(false);
    }
  };

  const handleFilterChange = async (type: 'video' | 'group') => {
    const newVideoFilter = type === 'video' ? !videoFilter : videoFilter;
    const newGroupFilter = type === 'group' ? !groupFilter : groupFilter;

    if (type === 'video') setVideoFilter(newVideoFilter);
    else setGroupFilter(newGroupFilter);

    try {
      const filteredFiles = await api.applyFilters(newVideoFilter, newGroupFilter, groupThreshold);
      setFiles(filteredFiles);
    } catch (error) {
      console.error('Filter error:', error);
    }
  };

  const handleGroupThresholdChange = async (newThreshold: number) => {
    setGroupThreshold(newThreshold);

    // If group filter is active, reapply with new threshold
    if (groupFilter) {
      try {
        const filteredFiles = await api.applyFilters(videoFilter, groupFilter, newThreshold);
        setFiles(filteredFiles);
      } catch (error) {
        console.error('Filter error:', error);
      }
    }
  };

  const handleToggleSelect = async (file: MediaFile) => {
    try {
      await api.updateFile(file.id, { is_selected: !file.is_selected });
      const updatedFile = { ...file, is_selected: !file.is_selected };
      setFiles(files.map(f => f.id === file.id ? updatedFile : f));

      // Update trimming state if the toggled file is currently being trimmed
      if (trimming && trimming.file.id === file.id) {
        setTrimming({ ...trimming, file: updatedFile });
      }
    } catch (error) {
      console.error('Update error:', error);
    }
  };

  const handleSelectAll = async () => {
    const allSelected = files.every(f => f.is_selected);
    const newSelection = !allSelected;

    for (const file of files) {
      if (file.is_selected !== newSelection) {
        await api.updateFile(file.id, { is_selected: newSelection });
      }
    }
    setFiles(files.map(f => ({ ...f, is_selected: newSelection })));
  };

  const handleExport = async () => {
    if (!exportPath) {
      alert('エクスポート先を指定してください');
      return;
    }

    try {
      // Send files in the current display order
      const fileIds = files.map(f => f.id);
      await api.exportFiles(exportPath, fileIds);
      setCurrentStep(4);
      // Poll export status
      const interval = setInterval(async () => {
        const status = await api.getExportStatus();
        setExportStatus(status);
        if (status.status === 'completed' || status.status === 'error') {
          clearInterval(interval);
          if (status.status === 'completed') {
            alert('エクスポートが完了しました');
          } else {
            alert('エクスポートに失敗しました');
          }
        }
      }, 1000);
    } catch (error) {
      console.error('Export error:', error);
      alert('エクスポートに失敗しました');
    }
  };

  const handleSaveProject = async () => {
    const filePath = prompt('プロジェクトファイルのパスを入力してください（例: D:\\projects\\my_project.json）:');
    if (!filePath) return;

    try {
      // Collect all current state
      const projectData = {
        version: '1.0',
        timestamp: new Date().toISOString(),
        folders,
        dateFilter: enableDateFilter ? { from: dateFrom, to: dateTo } : null,
        videoFilter,
        groupFilter,
        groupThreshold,
        sortOrder,
        exportPath,
        files: files.map(f => ({
          id: f.id,
          file_path: f.file_path,
          is_selected: f.is_selected,
          trim_start: f.trim_start,
          trim_end: f.trim_end
        }))
      };

      const result = await api.saveProject(filePath, projectData);
      alert(`プロジェクトを保存しました: ${result.file_path}`);
    } catch (error: any) {
      console.error('Save project error:', error);
      alert(`保存に失敗しました: ${error.response?.data?.detail || error.message}`);
    }
  };

  const handleLoadProject = async () => {
    const filePath = prompt('読み込むプロジェクトファイルのパスを入力してください:');
    if (!filePath) return;

    try {
      const projectData = await api.loadProject(filePath);

      // Restore state
      if (projectData.folders) setFolders(projectData.folders);
      if (projectData.dateFilter) {
        setEnableDateFilter(true);
        setDateFrom(projectData.dateFilter.from || '');
        setDateTo(projectData.dateFilter.to || '');
      } else {
        setEnableDateFilter(false);
        setDateFrom('');
        setDateTo('');
      }
      if (projectData.videoFilter !== undefined) setVideoFilter(projectData.videoFilter);
      if (projectData.groupFilter !== undefined) setGroupFilter(projectData.groupFilter);
      if (projectData.groupThreshold !== undefined) setGroupThreshold(projectData.groupThreshold);
      if (projectData.sortOrder) setSortOrder(projectData.sortOrder);
      if (projectData.exportPath) setExportPath(projectData.exportPath);

      // Restore files and their settings
      if (projectData.files) {
        // Update files with saved selections and trim settings
        const updatedFiles = files.map(f => {
          const savedFile = projectData.files.find((sf: any) => sf.file_path === f.file_path);
          if (savedFile) {
            return {
              ...f,
              is_selected: savedFile.is_selected,
              trim_start: savedFile.trim_start,
              trim_end: savedFile.trim_end
            };
          }
          return f;
        });
        setFiles(updatedFiles);

        // Update backend with restored settings
        for (const savedFile of projectData.files) {
          const currentFile = files.find(f => f.file_path === savedFile.file_path);
          if (currentFile) {
            try {
              await api.updateFile(currentFile.id, {
                is_selected: savedFile.is_selected,
                trim_start: savedFile.trim_start,
                trim_end: savedFile.trim_end
              });
            } catch (err) {
              console.error('Error updating file:', err);
            }
          }
        }
      }

      alert('プロジェクトを読み込みました');
    } catch (error: any) {
      console.error('Load project error:', error);
      alert(`読み込みに失敗しました: ${error.response?.data?.detail || error.message}`);
    }
  };

  const handleOpenTrim = (file: MediaFile) => {
    setTrimming({
      file,
      start: file.trim_start || 0,
      end: file.trim_end || file.duration || 0
    });
  };

  const handleSaveTrim = async () => {
    if (!trimming) return;

    try {
      await api.updateFile(trimming.file.id, {
        trim_start: trimming.start,
        trim_end: trimming.end
      });
      setFiles(files.map(f => f.id === trimming.file.id ? {
        ...f,
        trim_start: trimming.start,
        trim_end: trimming.end
      } : f));
      setTrimming(null);
    } catch (error) {
      console.error('Trim error:', error);
    }
  };

  const handleResetTrim = () => {
    if (!trimming) return;
    setTrimming({
      ...trimming,
      start: 0,
      end: trimming.file.duration || 0
    });
  };

  const switchToVideo = (direction: 'next' | 'prev') => {
    if (!trimming) return;

    // Save current trim settings
    const newSettings = new Map(trimSettings);
    newSettings.set(trimming.file.id, { start: trimming.start, end: trimming.end });
    setTrimSettings(newSettings);

    // Find all video files
    const videoFiles = files.filter(f => f.file_type === 'video' && f.duration);
    const currentIndex = videoFiles.findIndex(f => f.id === trimming.file.id);

    if (currentIndex === -1) return;

    // Calculate next index (no looping)
    let nextIndex;
    if (direction === 'next') {
      nextIndex = currentIndex + 1;
      if (nextIndex >= videoFiles.length) return; // Don't loop, stay at last
    } else {
      nextIndex = currentIndex - 1;
      if (nextIndex < 0) return; // Don't loop, stay at first
    }

    const nextVideo = videoFiles[nextIndex];

    // Load saved settings or use defaults
    const savedSettings = newSettings.get(nextVideo.id);
    setTrimming({
      file: nextVideo,
      start: savedSettings?.start ?? 0,
      end: savedSettings?.end ?? (nextVideo.duration || 0)
    });
  };

  const handleSortChange = (newSortOrder: 'capture_time' | 'filename' | 'manual') => {
    setSortOrder(newSortOrder);

    if (newSortOrder === 'manual') {
      // Manual mode: keep current order
      return;
    }

    const sortedFiles = [...files].sort((a, b) => {
      if (newSortOrder === 'capture_time') {
        return new Date(a.capture_time).getTime() - new Date(b.capture_time).getTime();
      } else if (newSortOrder === 'filename') {
        const nameA = a.file_path.split(/[/\\]/).pop() || '';
        const nameB = b.file_path.split(/[/\\]/).pop() || '';
        return nameA.localeCompare(nameB);
      }
      return 0;
    });

    setFiles(sortedFiles);
  };

  const handleDragStart = (e: React.DragEvent, index: number) => {
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', index.toString());
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = (e: React.DragEvent, dropIndex: number) => {
    e.preventDefault();

    if (sortOrder !== 'manual') {
      alert('手動並び替えを使用するには、ソート順を「手動」に変更してください');
      return;
    }

    const dragIndex = parseInt(e.dataTransfer.getData('text/plain'));

    if (dragIndex === dropIndex) return;

    const newFiles = [...files];
    const [draggedFile] = newFiles.splice(dragIndex, 1);
    newFiles.splice(dropIndex, 0, draggedFile);

    setFiles(newFiles);
  };

  const handlePlayAtPosition = (position: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = position;
      videoRef.current.play();
    }
  };

  const handleSkip = useCallback((seconds: number) => {
    if (!videoRef.current || !trimming) return;
    const video = videoRef.current;

    // Wait for video metadata to load if not already loaded
    if (!video.duration || isNaN(video.duration)) {
      video.addEventListener('loadedmetadata', () => {
        const duration = video.duration;
        const currentTime = video.currentTime;
        const newTime = Math.max(0, Math.min(duration, currentTime + seconds));
        video.currentTime = newTime;
      }, { once: true });
      return;
    }

    const duration = video.duration;
    const currentTime = video.currentTime;
    const newTime = Math.max(0, Math.min(duration, currentTime + seconds));

    // Pause the video first to prevent interference
    const wasPlaying = !video.paused;
    if (wasPlaying) {
      video.pause();
    }

    // Use requestAnimationFrame to ensure the browser is ready
    requestAnimationFrame(() => {
      video.currentTime = newTime;

      // Resume playback if it was playing
      if (wasPlaying) {
        video.play();
      }
    });
  }, [trimming]);

  const handleKeyDown = (e: KeyboardEvent) => {
    if (!trimming) return;

    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (e.ctrlKey && e.shiftKey) {
        handleSkip(-30);
      } else if (e.ctrlKey) {
        handleSkip(-5);
      } else {
        handleSkip(-1);
      }
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (e.ctrlKey && e.shiftKey) {
        handleSkip(30);
      } else if (e.ctrlKey) {
        handleSkip(5);
      } else {
        handleSkip(1);
      }
    } else if (e.key === ' ') {
      e.preventDefault();
      if (videoRef.current) {
        if (videoRef.current.paused) {
          videoRef.current.play();
        } else {
          videoRef.current.pause();
        }
      }
    } else if (e.key === 's' || e.key === 'S') {
      // S key: Set current position as Start point
      e.preventDefault();
      const video = videoRef.current;
      if (video && trimming) {
        setTrimming({
          ...trimming,
          start: video.currentTime
        });
      }
    } else if (e.key === 'e' || e.key === 'E') {
      // E key: Set current position as End point
      e.preventDefault();
      const video = videoRef.current;
      if (video && trimming) {
        setTrimming({
          ...trimming,
          end: video.currentTime
        });
      }
    } else if (e.key === 'c' || e.key === 'C') {
      // C key: Clear (reset to initial state)
      e.preventDefault();
      if (trimming) {
        setTrimming({
          ...trimming,
          start: 0,
          end: trimming.file.duration || 0
        });
      }
    } else if (e.key === 'ArrowUp') {
      // Up arrow: Previous video
      e.preventDefault();
      switchToVideo('prev');
    } else if (e.key === 'ArrowDown') {
      // Down arrow: Next video
      e.preventDefault();
      switchToVideo('next');
    } else if (e.key === 'x' || e.key === 'X') {
      // X key: Toggle selection (export target)
      e.preventDefault();
      if (trimming) {
        handleToggleSelect(trimming.file);
      }
    }
  };

  useEffect(() => {
    if (trimming) {
      window.addEventListener('keydown', handleKeyDown as any);
      return () => window.removeEventListener('keydown', handleKeyDown as any);
    }
  }, [trimming]);

  // ESC key to close image preview modal
  useEffect(() => {
    const handleEscKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (imagePreview) {
          setImagePreview(null);
        }
        if (trimming) {
          setTrimming(null);
        }
      }
    };

    window.addEventListener('keydown', handleEscKey);
    return () => window.removeEventListener('keydown', handleEscKey);
  }, [imagePreview, trimming]);

  // Set video src only once when trimming modal opens
  const trimmingFileIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (trimming && videoRef.current) {
      const video = videoRef.current;
      const videoSrc = `http://localhost:8000/api/preview/${trimming.file.id}`;

      // Only set src if the file ID has actually changed
      if (trimmingFileIdRef.current !== trimming.file.id) {
        trimmingFileIdRef.current = trimming.file.id;
        video.src = videoSrc;
        video.load();
      }
    } else if (!trimming) {
      // Reset when modal is closed
      trimmingFileIdRef.current = null;
    }
  }, [trimming]);

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  const steps = [
    { num: 1, title: 'フォルダ選択', desc: 'スキャンするフォルダを追加' },
    { num: 2, title: 'ファイル確認・フィルタ', desc: '必要なファイルを選択' },
    { num: 3, title: 'エクスポート設定', desc: 'エクスポート先を指定' },
    { num: 4, title: '完了', desc: 'エクスポート実行' }
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-50">
      {/* Header */}
      <header className="bg-white shadow-md">
        <div className="max-w-7xl mx-auto px-4 py-4 sm:px-6 lg:px-8">
          <h1 className="text-3xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600">
            🎬 Video Auto Editor
          </h1>
        </div>
      </header>

      {/* Progress Steps */}
      <div className="max-w-7xl mx-auto px-4 py-6 sm:px-6 lg:px-8">
        <div className="bg-white rounded-lg shadow-md p-6 mb-6">
          <div className="flex items-center justify-between">
            {steps.map((step, idx) => (
              <div key={step.num} className="flex items-center flex-1">
                <div className="flex flex-col items-center flex-1">
                  <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-lg ${
                    currentStep >= step.num
                      ? 'bg-gradient-to-r from-blue-500 to-indigo-500 text-white'
                      : 'bg-gray-200 text-gray-500'
                  }`}>
                    {step.num}
                  </div>
                  <div className="mt-2 text-center">
                    <p className={`font-semibold ${currentStep >= step.num ? 'text-blue-600' : 'text-gray-500'}`}>
                      {step.title}
                    </p>
                    <p className="text-xs text-gray-500">{step.desc}</p>
                  </div>
                </div>
                {idx < steps.length - 1 && (
                  <div className={`h-1 flex-1 mx-2 ${
                    currentStep > step.num ? 'bg-gradient-to-r from-blue-500 to-indigo-500' : 'bg-gray-200'
                  }`} />
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Step 1: Folder Selection */}
        {currentStep === 1 && (
          <div className="bg-white rounded-lg shadow-md p-6 mb-6">
            <h2 className="text-2xl font-bold mb-4 text-gray-800">📁 スキャンするフォルダを選択</h2>

            {/* Hidden file input for folder selection */}
            <input
              ref={folderInputRef}
              type="file"
              // @ts-ignore
              webkitdirectory=""
              directory=""
              multiple
              onChange={handleFolderSelect}
              className="hidden"
            />

            <div className="mb-4">
              <div className="flex gap-3 mb-3">
                <button
                  onClick={handleBrowseFolder}
                  className="flex-1 px-6 py-4 bg-gradient-to-r from-green-500 to-emerald-500 text-white rounded-lg hover:from-green-600 hover:to-emerald-600 font-bold text-lg shadow-lg flex items-center justify-center gap-2"
                >
                  📂 フォルダを参照して選択
                </button>
              </div>

              <div className="relative">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-gray-300"></div>
                </div>
                <div className="relative flex justify-center text-sm">
                  <span className="px-2 bg-white text-gray-500">または</span>
                </div>
              </div>

              <div className="flex gap-3 mt-3">
                <input
                  type="text"
                  placeholder="フォルダパスを手動入力 (例: C:\Users\user\Videos)"
                  value={folderInput}
                  onChange={(e) => setFolderInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleAddFolder()}
                  className="flex-1 px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
                <button
                  onClick={handleAddFolder}
                  className="px-6 py-3 bg-blue-500 text-white rounded-lg hover:bg-blue-600 font-semibold"
                >
                  追加
                </button>
              </div>
              <p className="mt-2 text-sm text-gray-500">
                💡 複数のフォルダを追加できます。サブフォルダも自動的にスキャンされます。
              </p>
            </div>

            {folders.length > 0 && (
              <div className="mb-4">
                <h3 className="font-semibold mb-2 text-gray-700">選択中のフォルダ ({folders.length})</h3>
                <div className="space-y-2">
                  {folders.map((folder, idx) => (
                    <div key={idx} className="flex items-center justify-between bg-blue-50 p-3 rounded-lg">
                      <span className="text-gray-700 break-all">{folder}</span>
                      <button
                        onClick={() => handleRemoveFolder(folder)}
                        className="ml-3 px-3 py-1 bg-red-500 text-white rounded hover:bg-red-600 text-sm"
                      >
                        削除
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Date Filter Section */}
            <div className="mb-4 border-t pt-4">
              <div className="flex items-center gap-3 mb-3">
                <input
                  type="checkbox"
                  id="enableDateFilter"
                  checked={enableDateFilter}
                  onChange={(e) => setEnableDateFilter(e.target.checked)}
                  className="w-5 h-5"
                />
                <label htmlFor="enableDateFilter" className="text-lg font-semibold text-gray-800 cursor-pointer">
                  📅 撮影日時でフィルタ (オプション)
                </label>
              </div>

              {enableDateFilter && (
                <div className="space-y-4 bg-blue-50 p-4 rounded-lg">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-semibold mb-2 text-gray-700">開始日時 (From)</label>
                      <input
                        type="datetime-local"
                        value={dateFrom}
                        onChange={(e) => setDateFrom(e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-semibold mb-2 text-gray-700">終了日時 (To)</label>
                      <input
                        type="datetime-local"
                        value={dateTo}
                        onChange={(e) => setDateTo(e.target.value)}
                        className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                      />
                    </div>
                  </div>

                  <div>
                    <p className="text-sm font-semibold mb-2 text-gray-700">クイック選択:</p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => handleQuickDate('today')}
                        className="px-3 py-1 bg-white border border-blue-300 text-blue-700 rounded hover:bg-blue-100 text-sm font-semibold"
                      >
                        今日
                      </button>
                      <button
                        onClick={() => handleQuickDate('week')}
                        className="px-3 py-1 bg-white border border-blue-300 text-blue-700 rounded hover:bg-blue-100 text-sm font-semibold"
                      >
                        今週
                      </button>
                      <button
                        onClick={() => handleQuickDate('month')}
                        className="px-3 py-1 bg-white border border-blue-300 text-blue-700 rounded hover:bg-blue-100 text-sm font-semibold"
                      >
                        今月
                      </button>
                      <button
                        onClick={() => handleQuickDate('7days')}
                        className="px-3 py-1 bg-white border border-blue-300 text-blue-700 rounded hover:bg-blue-100 text-sm font-semibold"
                      >
                        過去7日間
                      </button>
                      <button
                        onClick={() => handleQuickDate('30days')}
                        className="px-3 py-1 bg-white border border-blue-300 text-blue-700 rounded hover:bg-blue-100 text-sm font-semibold"
                      >
                        過去30日間
                      </button>
                    </div>
                  </div>

                  <p className="text-xs text-gray-600">
                    💡 開始日時・終了日時のどちらか一方のみの指定も可能です
                  </p>
                </div>
              )}
            </div>

            <button
              onClick={handleScan}
              disabled={loading || folders.length === 0}
              className="w-full px-6 py-4 bg-gradient-to-r from-blue-500 to-indigo-500 text-white rounded-lg hover:from-blue-600 hover:to-indigo-600 disabled:from-gray-300 disabled:to-gray-400 font-bold text-lg shadow-lg"
            >
              {loading ? '📂 スキャン中...' : '🔍 フォルダをスキャン'}
            </button>
          </div>
        )}

        {/* Statistics Display */}
        {stats && currentStep >= 2 && (
          <div className="bg-gradient-to-r from-green-50 to-emerald-50 rounded-lg shadow-md p-6 mb-6 border border-green-200">
            <h2 className="text-xl font-bold mb-4 text-gray-800">📊 スキャン結果</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="bg-white p-4 rounded-lg shadow">
                <p className="text-sm text-gray-600">総ファイル数</p>
                <p className="text-2xl font-bold text-blue-600">{stats.total_files}</p>
              </div>
              <div className="bg-white p-4 rounded-lg shadow">
                <p className="text-sm text-gray-600">動画</p>
                <p className="text-2xl font-bold text-indigo-600">{stats.video_count}</p>
                <p className="text-xs text-gray-500">{(stats.video_size / (1024 * 1024)).toFixed(1)} MB</p>
              </div>
              <div className="bg-white p-4 rounded-lg shadow">
                <p className="text-sm text-gray-600">画像</p>
                <p className="text-2xl font-bold text-green-600">{stats.image_count}</p>
                <p className="text-xs text-gray-500">{(stats.image_size / (1024 * 1024)).toFixed(1)} MB</p>
              </div>
              <div className="bg-white p-4 rounded-lg shadow">
                <p className="text-sm text-gray-600">合計サイズ</p>
                <p className="text-2xl font-bold text-purple-600">{(stats.total_size / (1024 * 1024)).toFixed(1)}</p>
                <p className="text-xs text-gray-500">MB</p>
              </div>
            </div>
            {stats.date_range_start && stats.date_range_end && (
              <div className="mt-4 bg-white p-3 rounded-lg">
                <p className="text-sm text-gray-600">
                  📅 撮影期間: <strong>{new Date(stats.date_range_start).toLocaleString('ja-JP')}</strong> ～ <strong>{new Date(stats.date_range_end).toLocaleString('ja-JP')}</strong>
                </p>
              </div>
            )}
          </div>
        )}

        {/* Step 2: File List and Filters */}
        {currentStep >= 2 && files.length > 0 && (
          <>
            <div className="bg-white p-6 rounded-lg shadow-md mb-6">
              <h2 className="text-2xl font-bold mb-4 text-gray-800">🎯 フィルタ・ソート設定</h2>
              <div className="space-y-4">
                <div className="flex gap-6 items-center">
                  <label className="flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={videoFilter}
                      onChange={() => handleFilterChange('video')}
                      className="w-5 h-5 text-blue-600"
                    />
                    <span className="font-medium">📹 動画撮影中の写真を除外</span>
                  </label>
                  <div className="flex items-center gap-3">
                    <label className="flex items-center gap-3 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={groupFilter}
                        onChange={() => handleFilterChange('group')}
                        className="w-5 h-5 text-blue-600"
                      />
                      <span className="font-medium">📸 連続撮影写真をグループ化</span>
                    </label>
                    <input
                      type="number"
                      min="1"
                      max="60"
                      value={groupThreshold}
                      onChange={(e) => handleGroupThresholdChange(parseInt(e.target.value) || 1)}
                      disabled={!groupFilter}
                      className="w-16 px-2 py-1 border rounded text-center disabled:bg-gray-100 disabled:text-gray-400"
                    />
                    <span className="text-sm text-gray-600">秒以内</span>
                  </div>
                  <button
                    onClick={handleSelectAll}
                    className="ml-auto px-4 py-2 bg-indigo-500 text-white rounded-lg hover:bg-indigo-600 font-semibold"
                  >
                    {files.every(f => f.is_selected) ? '全選択解除' : '全選択'}
                  </button>
                </div>

                <div className="flex gap-3 items-center pt-2 border-t">
                  <span className="font-semibold text-gray-700">ソート順:</span>
                  <button
                    onClick={() => handleSortChange('capture_time')}
                    className={`px-4 py-2 rounded-lg font-semibold transition ${
                      sortOrder === 'capture_time'
                        ? 'bg-blue-500 text-white'
                        : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                    }`}
                  >
                    📅 撮影日時順
                  </button>
                  <button
                    onClick={() => handleSortChange('filename')}
                    className={`px-4 py-2 rounded-lg font-semibold transition ${
                      sortOrder === 'filename'
                        ? 'bg-blue-500 text-white'
                        : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                    }`}
                  >
                    📝 ファイル名順
                  </button>
                  <button
                    onClick={() => handleSortChange('manual')}
                    className={`px-4 py-2 rounded-lg font-semibold transition ${
                      sortOrder === 'manual'
                        ? 'bg-blue-500 text-white'
                        : 'bg-gray-200 text-gray-700 hover:bg-gray-300'
                    }`}
                  >
                    ✋ 手動（ドラッグ&ドロップ）
                  </button>
                  <button
                    onClick={handleSaveProject}
                    className="ml-auto px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 font-semibold"
                  >
                    💾 プロジェクト保存
                  </button>
                  <button
                    onClick={handleLoadProject}
                    className="px-4 py-2 bg-orange-500 text-white rounded-lg hover:bg-orange-600 font-semibold"
                  >
                    📂 プロジェクト読み込み
                  </button>
                  {sortOrder === 'manual' && (
                    <span className="text-sm text-blue-600 font-medium">
                      💡 ファイルをドラッグして並び替えできます
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-white rounded-lg shadow-md mb-6 overflow-visible">
              <div className="p-6 border-b bg-gradient-to-r from-blue-500 to-indigo-500">
                <h2 className="text-2xl font-bold text-white">
                  📋 メディアファイル一覧 ({files.filter(f => f.is_selected).length} / {files.length} 選択)
                </h2>
              </div>
              <div className="divide-y overflow-visible">
                {files.map((file, index) => (
                  <div
                    key={file.id}
                    draggable={sortOrder === 'manual'}
                    onDragStart={(e) => handleDragStart(e, index)}
                    onDragOver={handleDragOver}
                    onDrop={(e) => handleDrop(e, index)}
                    className={`p-4 flex gap-4 hover:bg-gray-50 transition overflow-visible ${
                      !file.is_selected ? 'bg-gray-50 opacity-60' : ''
                    } ${sortOrder === 'manual' ? 'cursor-move' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={file.is_selected}
                      onChange={() => handleToggleSelect(file)}
                      className="w-6 h-6 mt-1"
                    />

                    {/* Thumbnail */}
                    <div className="w-32 h-32 flex-shrink-0 bg-gray-200 rounded-lg overflow-hidden cursor-pointer">
                      <img
                        src={`http://localhost:8000/api/thumbnail/${file.id}`}
                        alt="Thumbnail"
                        className="w-full h-full object-cover"
                        onClick={() => file.file_type === 'image' && setImagePreview(file)}
                        onMouseEnter={(e) => {
                          if (file.file_type === 'image') {
                            const rect = e.currentTarget.getBoundingClientRect();
                            setHoverPreview({ file, x: rect.left, y: rect.top });
                          }
                        }}
                        onMouseLeave={() => setHoverPreview(null)}
                        onError={(e) => {
                          e.currentTarget.src = 'data:image/svg+xml,%3Csvg xmlns="http://www.w3.org/2000/svg" width="100" height="100"%3E%3Crect fill="%23ddd" width="100" height="100"/%3E%3Ctext fill="%23999" x="50%25" y="50%25" text-anchor="middle" dominant-baseline="middle"%3ENo Image%3C/text%3E%3C/svg%3E';
                        }}
                      />
                    </div>

                    <div className="flex-1">
                      <div className="flex items-center gap-2 mb-2">
                        <span className={`px-3 py-1 text-sm rounded-full font-semibold ${
                          file.file_type === 'video'
                            ? 'bg-blue-100 text-blue-800'
                            : 'bg-green-100 text-green-800'
                        }`}>
                          {file.file_type === 'video' ? '🎥 動画' : '🖼️ 写真'}
                        </span>
                        {file.is_filtered_by_video && (
                          <span className="px-3 py-1 text-sm rounded-full bg-red-100 text-red-800 font-semibold">
                            🚫 動画内
                          </span>
                        )}
                        {file.is_filtered_by_group && (
                          <span className="px-3 py-1 text-sm rounded-full bg-yellow-100 text-yellow-800 font-semibold">
                            👥 グループ
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-medium mb-1 break-all text-gray-800">{file.file_path}</p>
                      <p className="text-xs text-gray-600">
                        📅 {new Date(file.capture_time).toLocaleString('ja-JP')} |
                        💾 {formatFileSize(file.file_size)}
                        {file.duration && ` | ⏱️ ${formatTime(file.duration)}`}
                        {file.width && file.height && ` | 📐 ${file.width}x${file.height}`}
                      </p>
                      {file.trim_start !== null && file.trim_end !== null && (
                        <p className="text-sm text-blue-600 mt-1 font-semibold">
                          ✂️ トリミング: {formatTime(file.trim_start)} - {formatTime(file.trim_end)}
                        </p>
                      )}
                    </div>

                    {file.file_type === 'video' && file.duration && (
                      <button
                        onClick={() => handleOpenTrim(file)}
                        className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 font-semibold h-fit"
                      >
                        ✂️ トリミング
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {currentStep === 2 && (
              <button
                onClick={() => setCurrentStep(3)}
                className="w-full px-6 py-4 bg-gradient-to-r from-blue-500 to-indigo-500 text-white rounded-lg hover:from-blue-600 hover:to-indigo-600 font-bold text-lg shadow-lg"
              >
                次へ：エクスポート設定 →
              </button>
            )}
          </>
        )}

        {/* Step 3: Export Settings */}
        {currentStep === 3 && (
          <div className="bg-white rounded-lg shadow-md p-6 mb-6">
            <h2 className="text-2xl font-bold mb-4 text-gray-800">💾 エクスポート設定</h2>
            <div className="mb-4">
              <label className="block font-semibold mb-2 text-gray-700">エクスポート先フォルダ</label>
              <input
                type="text"
                placeholder="例: C:\Users\user\export"
                value={exportPath}
                onChange={(e) => setExportPath(e.target.value)}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
              <p className="mt-2 text-sm text-gray-500">
                💡 選択したファイルが連番（00000001, 00000002...）でエクスポートされます
              </p>
            </div>

            <button
              onClick={handleExport}
              disabled={!exportPath}
              className="w-full px-6 py-4 bg-gradient-to-r from-green-500 to-emerald-500 text-white rounded-lg hover:from-green-600 hover:to-emerald-600 disabled:from-gray-300 disabled:to-gray-400 font-bold text-lg shadow-lg"
            >
              🚀 エクスポート実行
            </button>
          </div>
        )}

        {/* Step 4: Export Progress */}
        {exportStatus && exportStatus.status === 'running' && (
          <div className="bg-white p-6 rounded-lg shadow-md mb-6">
            <h2 className="text-2xl font-bold mb-4 text-gray-800">⏳ エクスポート進捗</h2>
            <div className="w-full bg-gray-200 rounded-full h-6 mb-3">
              <div
                className="bg-gradient-to-r from-green-400 to-emerald-500 h-6 rounded-full transition-all flex items-center justify-center text-white font-semibold text-sm"
                style={{ width: `${(exportStatus.progress / exportStatus.total) * 100}%` }}
              >
                {Math.round((exportStatus.progress / exportStatus.total) * 100)}%
              </div>
            </div>
            <p className="text-center text-gray-600">
              {exportStatus.progress} / {exportStatus.total} - {exportStatus.current_file}
            </p>
          </div>
        )}
      </div>

      {/* Trim Modal */}
      {trimming && (
        <div
          className="fixed inset-0 bg-black bg-opacity-70 flex items-center justify-center p-4 z-50"
          onClick={() => setTrimming(null)}
        >
          <div
            className="bg-white rounded-xl p-6 max-w-4xl w-full max-h-[90vh] overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-2xl font-bold text-gray-800">✂️ 動画トリミング</h2>
              <span className="text-lg font-semibold text-blue-600">
                動画 {files.filter(f => f.file_type === 'video' && f.duration).findIndex(f => f.id === trimming.file.id) + 1}/{files.filter(f => f.file_type === 'video' && f.duration).length}
              </span>
            </div>
            <p className="text-sm text-gray-600 mb-4 break-all">{trimming.file.file_path}</p>

            {/* Video Player */}
            <div className={`mb-6 bg-black rounded-lg overflow-hidden relative border-4 ${
              trimming.file.is_selected ? 'border-blue-500' : 'border-red-500'
            }`}>
              <video
                ref={videoRef}
                controls
                className="w-full max-h-[400px]"
              />
              {/* Status Badge */}
              <div className={`absolute top-2 right-2 px-3 py-1 rounded-full text-white font-semibold text-sm ${
                trimming.file.is_selected ? 'bg-green-600' : 'bg-gray-600'
              }`}>
                {trimming.file.is_selected ? '✓ エクスポート対象' : '× 除外'}
              </div>
            </div>

            {/* Playback Controls */}
            <div className="mb-6 flex gap-3 justify-center">
              <button
                onClick={() => handleSkip(-1)}
                className="px-4 py-2 bg-gray-500 text-white rounded-lg hover:bg-gray-600 font-semibold"
              >
                ⏪ -1秒
              </button>
              <button
                onClick={() => handlePlayAtPosition(trimming.start)}
                className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 font-semibold"
              >
                ▶️ 開始位置から再生
              </button>
              <button
                onClick={() => handlePlayAtPosition(trimming.end - 5)}
                className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 font-semibold"
              >
                ▶️ 終了位置前から再生
              </button>
              <button
                onClick={() => handleSkip(1)}
                className="px-4 py-2 bg-gray-500 text-white rounded-lg hover:bg-gray-600 font-semibold"
              >
                ⏩ +1秒
              </button>
            </div>

            <div className="mb-4">
              <div className="flex justify-between items-center mb-2">
                <label className="font-semibold text-gray-700">
                  開始時間: {formatTime(trimming.start)}
                </label>
                <button
                  onClick={() => {
                    if (videoRef.current) {
                      setTrimming({ ...trimming, start: videoRef.current.currentTime });
                    }
                  }}
                  className="px-3 py-1 bg-green-500 text-white rounded hover:bg-green-600 text-sm"
                >
                  現在位置を開始点に
                </button>
              </div>
              <input
                type="range"
                min="0"
                max={trimming.file.duration || 0}
                step="0.1"
                value={trimming.start}
                onChange={(e) => setTrimming({ ...trimming, start: parseFloat(e.target.value) })}
                className="w-full h-3 bg-blue-200 rounded-lg appearance-none cursor-pointer"
              />
            </div>

            <div className="mb-6">
              <div className="flex justify-between items-center mb-2">
                <label className="font-semibold text-gray-700">
                  終了時間: {formatTime(trimming.end)}
                </label>
                <button
                  onClick={() => {
                    if (videoRef.current) {
                      setTrimming({ ...trimming, end: videoRef.current.currentTime });
                    }
                  }}
                  className="px-3 py-1 bg-green-500 text-white rounded hover:bg-green-600 text-sm"
                >
                  現在位置を終了点に
                </button>
              </div>
              <input
                type="range"
                min="0"
                max={trimming.file.duration || 0}
                step="0.1"
                value={trimming.end}
                onChange={(e) => setTrimming({ ...trimming, end: parseFloat(e.target.value) })}
                className="w-full h-3 bg-blue-200 rounded-lg appearance-none cursor-pointer"
              />
            </div>

            <div className="bg-blue-50 p-4 rounded-lg mb-6">
              <p className="text-sm text-gray-700">
                <strong>💡 ショートカットキー:</strong><br/>
                • スペースキー: 再生/一時停止<br/>
                • ← (左矢印): 1秒戻る<br/>
                • → (右矢印): 1秒進む<br/>
                • Ctrl + ←: 5秒戻る<br/>
                • Ctrl + →: 5秒進む<br/>
                • Ctrl + Shift + ←: 30秒戻る<br/>
                • Ctrl + Shift + →: 30秒進む<br/>
                • S キー: 現在位置を開始点に設定<br/>
                • E キー: 現在位置を終了点に設定<br/>
                • C キー: 初期状態に戻す（クリア）<br/>
                • X キー: エクスポート対象/除外をトグル<br/>
                • ↑ (上矢印): 前の動画に切り替え<br/>
                • ↓ (下矢印): 次の動画に切り替え
              </p>
            </div>

            <div className="flex gap-3">
              <button
                onClick={handleResetTrim}
                className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 font-semibold"
              >
                🔄 初期状態に戻す
              </button>
              <button
                onClick={() => setTrimming(null)}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 font-semibold"
              >
                キャンセル
              </button>
              <button
                onClick={handleSaveTrim}
                className="flex-1 px-4 py-2 bg-gradient-to-r from-blue-500 to-indigo-500 text-white rounded-lg hover:from-blue-600 hover:to-indigo-600 font-bold"
              >
                💾 保存
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image Preview Modal */}
      {imagePreview && (
        <div
          className="fixed inset-0 bg-gray-900 bg-opacity-95 backdrop-blur-md flex items-center justify-center p-4 z-50"
          onClick={() => setImagePreview(null)}
        >
          <div className="relative max-w-[95vw] max-h-[95vh] flex flex-col items-center">
            <div className="relative bg-white rounded-2xl shadow-2xl overflow-hidden border-4 border-gray-300">
              <img
                src={`http://localhost:8000/api/preview/${imagePreview.id}`}
                alt="Preview"
                className="max-w-[90vw] max-h-[85vh] object-contain"
                onClick={(e) => e.stopPropagation()}
              />
            </div>
            <button
              onClick={() => setImagePreview(null)}
              className="absolute top-4 right-4 w-14 h-14 bg-red-500 hover:bg-red-600 text-white rounded-full flex items-center justify-center text-2xl font-bold shadow-lg transition-all hover:scale-110"
            >
              ✕
            </button>
            <div className="mt-4 bg-white bg-opacity-95 backdrop-blur-sm text-gray-900 px-6 py-4 rounded-xl shadow-lg max-w-4xl">
              <p className="text-sm font-semibold break-all mb-2">{imagePreview.file_path.split(/[/\\]/).pop()}</p>
              <div className="flex items-center gap-4 text-xs text-gray-600">
                <span>📅 {new Date(imagePreview.capture_time).toLocaleString('ja-JP')}</span>
                {imagePreview.width && imagePreview.height && (
                  <span>📐 {imagePreview.width}x{imagePreview.height}</span>
                )}
                <span>💾 {formatFileSize(imagePreview.file_size)}</span>
              </div>
              <p className="text-xs text-blue-500 mt-2 flex items-center gap-1">
                <span>💡</span>
                <span>ESCキーまたは背景クリックで閉じます</span>
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Hover Preview - Fixed position, appears at thumbnail location */}
      {hoverPreview && (
        <img
          src={`http://localhost:8000/api/preview/${hoverPreview.file.id}`}
          alt="Preview"
          className="fixed rounded-lg shadow-2xl border-4 border-blue-400 pointer-events-none"
          style={{
            left: `${hoverPreview.x}px`,
            top: `${hoverPreview.y}px`,
            width: '400px',
            height: 'auto',
            zIndex: 9999
          }}
        />
      )}
    </div>
  );
}
