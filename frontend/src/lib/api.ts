import axios from 'axios';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';

export interface MediaFile {
  id: number;
  file_path: string;
  file_type: 'video' | 'image';
  file_size: number;
  capture_time: string;
  duration?: number;
  width?: number;
  height?: number;
  codec?: string;
  fps?: number;
  exif_data?: any;
  is_selected: boolean;
  is_filtered_by_video: boolean;
  is_filtered_by_group: boolean;
  group_id?: number;
  trim_start?: number;
  trim_end?: number;
  created_at: string;
  updated_at: string;
}

export interface ExportStatus {
  status: string;
  progress: number;
  total: number;
  current_file?: string;
}

export interface ScanStats {
  total_files: number;
  video_count: number;
  image_count: number;
  total_size: number;
  video_size: number;
  image_size: number;
  date_range_start?: string;
  date_range_end?: string;
}

export interface ScanResponse {
  files: MediaFile[];
  stats: ScanStats;
}

export const api = {
  async scanFolders(folders: string[], dateFrom?: string, dateTo?: string): Promise<ScanResponse> {
    const response = await axios.post(`${API_BASE_URL}/scan`, {
      folders,
      date_from: dateFrom,
      date_to: dateTo
    });
    return response.data;
  },

  async getFiles(): Promise<MediaFile[]> {
    const response = await axios.get(`${API_BASE_URL}/files`);
    return response.data;
  },

  async updateFile(id: number, data: { is_selected?: boolean; trim_start?: number; trim_end?: number }): Promise<MediaFile> {
    const response = await axios.patch(`${API_BASE_URL}/files/${id}`, data);
    return response.data;
  },

  async applyFilters(videoFilter: boolean, groupFilter: boolean, groupThreshold: number = 10): Promise<MediaFile[]> {
    const response = await axios.post(`${API_BASE_URL}/filters/apply`, {
      video_filter: videoFilter,
      group_filter: groupFilter,
      group_threshold: groupThreshold
    });
    return response.data;
  },

  async exportFiles(exportPath: string, fileIds: number[]): Promise<void> {
    await axios.post(`${API_BASE_URL}/export`, {
      export_path: exportPath,
      file_ids: fileIds
    });
  },

  async getExportStatus(): Promise<ExportStatus> {
    const response = await axios.get(`${API_BASE_URL}/export/status`);
    return response.data;
  },

  async saveProject(filePath: string, projectData: any): Promise<{ message: string; file_path: string }> {
    const response = await axios.post(`${API_BASE_URL}/project/save`, {
      file_path: filePath,
      project_data: projectData
    });
    return response.data;
  },

  async loadProject(filePath: string): Promise<any> {
    const response = await axios.post(`${API_BASE_URL}/project/load`, {
      file_path: filePath
    });
    return response.data;
  }
};
