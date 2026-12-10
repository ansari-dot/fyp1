import { AIAnalysisResult } from './sell-swap.service';
import { UploadedPhoto } from '../types/sell-swap.types';

export interface PendingAIHandoff {
  photo: UploadedPhoto;
  analysis: AIAnalysisResult;
}

let pendingHandoff: PendingAIHandoff | null = null;

export function setPendingAIHandoff(data: PendingAIHandoff): void {
  pendingHandoff = data;
}

export function consumePendingAIHandoff(): PendingAIHandoff | null {
  const data = pendingHandoff;
  pendingHandoff = null;
  return data;
}
