import { backendMode, config } from '../config';
import { ApiBackend } from './apiBackend';
import type { Backend } from './backend';
import { LocalBackend } from './localBackend';

export const backend: Backend =
  backendMode === 'api' ? new ApiBackend(config.apiUrl, config.uploadUrl) : new LocalBackend();
