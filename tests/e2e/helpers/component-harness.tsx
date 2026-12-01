import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AmpaReportModal } from '../../../src/components/AmpaReportModal';
import { ReadingsHistory } from '../../../src/components/ReadingsHistory';
import { ReadingCategoryBadge } from '../../../src/components/ReadingCategoryBadge';
import { StorageBanner } from '../../../src/components/StorageBanner';
import { useBackupImport } from '../../../src/hooks/useBackupImport';

function BackupFixture() {
  const { confirmAndExecuteImport, fileInputRef, handleImportJson } = useBackupImport();
  const [result, setResult] = useState('En espera');
  return <>
    <input type="file" ref={fileInputRef} onChange={handleImportJson} aria-label="Copia" />
    <button onClick={async () => {
      await confirmAndExecuteImport({
        onSuccess: count => setResult(`Importadas: ${count}`),
        onError: () => setResult('Error de importación'),
      });
      setResult(current => current === 'En espera' ? 'Sin importación' : current);
    }}>Confirmar</button>
    <p role="status">{result}</p>
  </>;
}

function UnsavedReadingFixture() {
  const [action, setAction] = useState('Sin acción');
  return <>
    <ReadingsHistory
      readings={[{ systolic: 120, diastolic: 80, pulse: 70, period: 'Mañana', timestamp: '2026-11-23T08:00:00Z' }]}
      onEdit={() => setAction('Edición no permitida')}
      onDelete={() => setAction('Borrado no permitido')}
    />
    <p role="status">{action}</p>
  </>;
}

export function mountFixture(scenario: 'badge' | 'backup' | 'storage' | 'empty-history' | 'unsaved-reading') {
  const root = createRoot(document.getElementById('root')!);
  if (scenario === 'badge') root.render(<>
    <section aria-label="Sin cifras"><ReadingCategoryBadge systolic={120} /></section>
    <section aria-label="Categoría explícita"><ReadingCategoryBadge category={{ label: 'Categoría sintética', color: 'bg-slate-50' }} /></section>
  </>);
  if (scenario === 'backup') root.render(<BackupFixture />);
  if (scenario === 'storage') root.render(<StorageBanner
    isPersistent={null}
    isStorageDismissed={false}
    isRequestingPersistence={false}
    persistenceMessage={{ text: 'Estado de prueba', type: 'info' }}
    onRequestPersistence={() => {}}
    onDismiss={() => {}}
  />);
  if (scenario === 'unsaved-reading') root.render(<UnsavedReadingFixture />);
  if (scenario === 'empty-history') root.render(<AmpaReportModal mode="history" onClose={() => root.unmount()} />);
}
