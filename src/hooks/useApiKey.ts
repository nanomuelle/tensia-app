import { useState, useRef, useCallback } from 'react';
import { getGeminiApiKey, setGeminiApiKey, removeGeminiApiKey } from '../services/settingsService';
import { testGeminiApiKey } from '../services/geminiService';

export interface ApiKeyTestResult {
  success: boolean;
  message: string;
}

export function useApiKey() {
  const [apiKey, setApiKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [reading, setReading] = useState(false);
  const pendingLoad = useRef<Promise<void> | null>(null);
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ApiKeyTestResult | null>(null);
  const [showKey, setShowKey] = useState(false);

  const loadApiKey = useCallback(() => {
    if (pendingLoad.current) return pendingLoad.current;
    setReading(true);
    pendingLoad.current = getGeminiApiKey().then(stored => {
      setApiKey(stored || '');
    }).finally(() => {
      pendingLoad.current = null;
      setReading(false);
    });
    return pendingLoad.current;
  }, []);

  const testKey = useCallback(async (): Promise<ApiKeyTestResult> => {
    setTesting(true);
    setTestResult(null);
    try {
      await testGeminiApiKey(apiKey);
      const res = { success: true, message: '¡Clave de API válida!' };
      setTestResult(res);
      return res;
    } catch (err: any) {
      const res = { success: false, message: err.message || 'Error al verificar.' };
      setTestResult(res);
      return res;
    } finally {
      setTesting(false);
    }
  }, [apiKey]);

  const saveApiKey = useCallback(async (): Promise<boolean> => {
    const key = apiKey.trim();
    setSaving(true);
    try {
      await setGeminiApiKey(key);
      setApiKey(key);
      return true;
    } catch (err) {
      setTestResult({ success: false, message: 'Error al guardar.' });
      return false;
    } finally {
      setSaving(false);
    }
  }, [apiKey]);

  const removeApiKey = useCallback(async (): Promise<boolean> => {
    try {
      await removeGeminiApiKey();
      setApiKey('');
      setTestResult({ success: true, message: 'Clave eliminada.' });
      return true;
    } catch (err) {
      return false;
    }
  }, []);

  return {
    apiKey,
    setApiKey,
    loading: reading || saving,
    testing,
    testResult,
    setTestResult,
    showKey,
    setShowKey,
    loadApiKey,
    saveApiKey,
    removeApiKey,
    testApiKey: testKey,
  };
}

export default useApiKey;
