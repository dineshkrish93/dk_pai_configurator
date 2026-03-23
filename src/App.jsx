import React, { useState } from 'react';
import './App.css';
import Sidebar from './Sidebar';
import Canvas from './Canvas';
import TerminalUI from './TerminalUI';
import Login from './Login';

function App() {
  const [currentUser, setCurrentUser] = useState(() => sessionStorage.getItem('currentUser') || null);
  const [widgets, setWidgets] = useState([]);
  const [canvasWidgets, setCanvasWidgets] = useState([]);
  const [connections, setConnections] = useState([]);
  const [toast, setToast] = useState(null);
  const [deployStep, setDeployStep] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [lastSavedData, setLastSavedData] = useState(null);
  const [isDeployModalOpen, setIsDeployModalOpen] = useState(false);
  const [isModalRestored, setIsModalRestored] = useState(false);
  const [deployedUrl, setDeployedUrl] = useState(null);
  const [isDestroyModalOpen, setIsDestroyModalOpen] = useState(false);
  const [destroyStep, setDestroyStep] = useState(0);

  // Restore deploy modal state and check live deployment on login
  React.useEffect(() => {
    if (!currentUser) return;

    // Restore modal from localStorage immediately (shows modal before fetch completes)
    const saved = localStorage.getItem(`deployModal_${currentUser}`);
    if (saved) {
      try {
        const { isOpen, step, url } = JSON.parse(saved);
        if (isOpen) {
          setIsDeployModalOpen(true);
          setIsModalRestored(true);
          // If interrupted at step 1/2, jump to 3 so polling starts
          setDeployStep(step <= 2 ? 3 : step);
          if (url) setDeployedUrl(url);
        }
      } catch (_) {}
    }

    // Check actual pod status — overrides restored step if needed
    fetch(`/api/deployment-status?username=${encodeURIComponent(currentUser)}`)
      .then(res => res.json())
      .then(status => {
        if (status.ready && status.url) {
          setDeployedUrl(status.url);
          setDeployStep(4);
        } else if (!status.ready && saved) {
          // If localStorage said step 4 but pod is gone, clear stale modal
          try {
            const { step } = JSON.parse(saved);
            if (step === 4) {
              localStorage.removeItem(`deployModal_${currentUser}`);
              setIsDeployModalOpen(false);
              setDeployStep(1);
              setDeployedUrl(null);
            }
          } catch (_) {}
        }
      })
      .catch(() => {});
  }, [currentUser]);

  // Persist deploy modal state to localStorage whenever it changes
  React.useEffect(() => {
    if (!currentUser || !isDeployModalOpen) return;
    localStorage.setItem(`deployModal_${currentUser}`, JSON.stringify({
      isOpen: true,
      step: deployStep,
      url: deployedUrl
    }));
  }, [currentUser, isDeployModalOpen, deployStep, deployedUrl]);

  // Poll for pod readiness whenever modal is open at step 3
  React.useEffect(() => {
    if (!isDeployModalOpen || deployStep !== 3 || !currentUser) return;

    let cancelled = false;
    let pollInterval;

    const checkStatus = async () => {
      try {
        const statusRes = await fetch(`/api/deployment-status?username=${encodeURIComponent(currentUser)}`);
        const status = await statusRes.json();
        if (!cancelled && status.ready && status.url) {
          setDeployedUrl(status.url);
          setDeployStep(4);
        }
      } catch (_) {}
    };

    checkStatus();
    pollInterval = setInterval(checkStatus, 5000);
    const timeout = setTimeout(() => clearInterval(pollInterval), 900000);

    return () => {
      cancelled = true;
      clearInterval(pollInterval);
      clearTimeout(timeout);
    };
  }, [isDeployModalOpen, deployStep, currentUser]);

  React.useEffect(() => {
    if (!currentUser) return;
    Promise.all([
      fetch(`/api/workspace?username=${encodeURIComponent(currentUser)}`).then(r => r.json()),
      fetch('/api/widgets').then(r => r.json()),
    ])
      .then(([wsData, widgetData]) => {
        setWidgets(Array.isArray(widgetData) ? widgetData : []);
        if (wsData.canvasWidgets) setCanvasWidgets(wsData.canvasWidgets);
        if (wsData.connections) setConnections(wsData.connections);
        setLastSavedData(JSON.stringify({
          canvasWidgets: wsData.canvasWidgets || [],
          connections: wsData.connections || []
        }));
        setIsLoading(false);
      })
      .catch(err => {
        console.error('Failed to load workspace:', err);
        setIsLoading(false);
        setLastSavedData(JSON.stringify({ canvasWidgets: [], connections: [] }));
        showToast('Failed to load local project data.', 'error');
      });
  }, [currentUser]);

  const currentDataString = JSON.stringify({ canvasWidgets, connections });
  const hasChanges = lastSavedData !== null && currentDataString !== lastSavedData;

  React.useEffect(() => {
    if (hasChanges && deployStep === 4) {
      setDeployStep(1);
    }
  }, [hasChanges, deployStep]);

  const persistWorkspace = async (newCanvas, newConnections) => {
    try {
      const dataToSave = { username: currentUser || 'default', canvasWidgets: newCanvas, connections: newConnections };
      await fetch('/api/workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dataToSave)
      });
      setLastSavedData(JSON.stringify({ canvasWidgets: newCanvas, connections: newConnections }));
      return true;
    } catch (err) {
      console.error('Failed to persist workspace:', err);
      return false;
    }
  };

  const handleSave = async () => {
    const success = await persistWorkspace(canvasWidgets, connections);
    if (success) {
      showToast('Workspace saved locally!', 'success');
    } else {
      showToast('Failed to save.', 'error');
    }
    return success;
  };

  // Sidebar Actions
  const handleAddWidget = async (name) => {
    const res = await fetch('/api/widgets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name })
    });
    const result = await res.json();
    if (result.success) {
      const id = result.id;
      setWidgets(prev => [...prev, {
        id,
        name,
        inputs:  [{ id: `in_${id}`,  name: 'Input',  dataType: 'Any' }],
        outputs: [{ id: `out_${id}`, name: 'Output', dataType: 'Any' }]
      }]);
    }
  };

  const handleDeleteWidget = async (widgetId) => {
    await fetch('/api/widgets', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id: widgetId })
    });
    setWidgets(prev => prev.filter(w => w.id !== widgetId));
  };

  const showToast = (message, type = 'error') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3000);
  };

  const handleDeploy = async () => {
    if (deployStep > 1 && deployStep < 4) return; 

    if (canvasWidgets.length === 0) {
      showToast('Cannot deploy an empty workspace!', 'error');
      return;
    }

    if (hasChanges) {
      const saved = await handleSave();
      if (!saved) return;
    }

    setDeployStep(1);
    setDeployedUrl(null);
    setIsDeployModalOpen(true);
    setIsModalRestored(false);
    showToast('Deployment initiated. Building template...', 'success');

    // Move to step 2 after a brief UI delay
    setTimeout(() => setDeployStep(2), 1500);

    const username = currentUser || 'default-user';

    try {
      const res = await fetch('/api/deploy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username,
          workspaceData: { canvasWidgets, connections }
        })
      });
      const result = await res.json();

      if (!res.ok || !result.success) {
        throw new Error(result.error || 'Deploy failed');
      }

      setDeployStep(3);
      // Polling handled by useEffect watching deployStep === 3
    } catch (err) {
      console.error(err);
      showToast('Deployment failed: ' + err.message, 'error');
      setIsDeployModalOpen(false);
      setDeployStep(1);
    }
  };

  const handleDestroy = () => {
    setDestroyStep(1);
    setIsDestroyModalOpen(true);

    const username = currentUser || 'default-user';

    setTimeout(async () => {
      setDestroyStep(2);
      try {
        const res = await fetch('/api/destroy', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username })
        });
        const result = await res.json();
        if (!res.ok || !result.success) throw new Error(result.error || 'Destroy failed');
        setDestroyStep(3);
      } catch (err) {
        showToast('Destroy failed: ' + err.message, 'error');
        setIsDestroyModalOpen(false);
        setDestroyStep(0);
      }
    }, 1800);
  };

  const handleDeployModalClose = () => {
    setIsDeployModalOpen(false);
    setIsModalRestored(false);
    if (currentUser) localStorage.removeItem(`deployModal_${currentUser}`);
  };

  const handleDestroyModalClose = () => {
    setIsDestroyModalOpen(false);
    setDestroyStep(0);
    setDeployedUrl(null);
    setDeployStep(1);
    if (currentUser) localStorage.removeItem(`deployModal_${currentUser}`);
  };

  // Sidebar filtered list — templates not currently on canvas
  const availableWidgets = widgets.filter(w => !canvasWidgets.some(cw => cw.id === w.id));

  // Canvas Actions
  const handleDropToCanvas = (widgetId, position) => {
    const template = widgets.find(w => w.id === widgetId);
    if (!template) return;

    const newCanvasWidget = {
      ...template,
      instanceId: `inst_${Date.now()}`,
      position,
      inputs:  JSON.parse(JSON.stringify(template.inputs  || [])),
      outputs: JSON.parse(JSON.stringify(template.outputs || []))
    };

    setCanvasWidgets(prev => [...prev, newCanvasWidget]);
  };

  const handleRemoveWidget = (instanceId) => {
    setCanvasWidgets(prev => prev.filter(w => w.instanceId !== instanceId));
    setConnections(prev => prev.filter(c => c.fromInstance !== instanceId && c.toInstance !== instanceId));
    showToast('Widget removed from workspace.', 'success');
  };

  const handleMoveWidget = (instanceId, newPosition) => {
    setCanvasWidgets(prev => prev.map(w =>
      w.instanceId === instanceId ? { ...w, position: newPosition } : w
    ));
  };

  // Connection Actions
  const handleAddConnection = (connection) => {
    const existing = connections.find(c =>
      c.toInstance === connection.toInstance &&
      c.toPort === connection.toPort
    );
    if (!existing) {
      setConnections(prev => [...prev, connection]);
    }
  };

  const handleRemoveConnection = (connId) => {
    setConnections(prev => prev.filter(c => c.id !== connId));
  };

  return (
    <div className="app-container">
      <header className="app-header">
        <h1>PAI Configurator</h1>
        {deployedUrl && (
          <div className="live-url-group">
            <a
              href={deployedUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="live-url-badge"
            >
              <span className="live-dot" />
              <span className="live-label">App is Live</span>
              <span className="live-open">Open ↗</span>
            </a>
            <button
              className="destroy-btn"
              onClick={handleDestroy}
            >
              Destroy
            </button>
          </div>
        )}
        <div className="header-actions">
          {currentUser && (
            <span className="user-greeting" style={{ marginRight: '15px', color: 'var(--text-secondary)' }}>
              Welcome, <strong>{currentUser}</strong>
            </span>
          )}
          <button
            className={`deploy-btn ${deployStep === 4 ? '' : deployStep > 1 ? 'deploy-active' : ''}`}
            onClick={handleDeploy}
            disabled={(deployStep === 4 && !hasChanges) || (deployStep > 1 && deployStep < 4)}
          >
            {deployStep === 4 && !hasChanges ? 'Deployed' : deployStep > 1 && deployStep < 4 ? 'Deploying...' : 'Deploy'}
          </button>
          {currentUser && (
            <button
               className="logout-btn"
               style={{ marginLeft: '10px', background: 'transparent', border: '1px solid var(--border-color)', color: 'var(--text-primary)', padding: '6px 12px', borderRadius: '4px', cursor: 'pointer' }}
               onClick={() => {
                 sessionStorage.removeItem('currentUser');
                 setCurrentUser(null);
                 setIsDeployModalOpen(false);
                 setIsModalRestored(false);
                 setDeployStep(1);
                 setDeployedUrl(null);
                 setCanvasWidgets([]);
                 setConnections([]);
                 setWidgets([]);
                 setIsLoading(true);
               }}
            >
              Log Out
            </button>
          )}
        </div>
      </header>
      <main className="app-main">
        {!currentUser ? (
          <Login onLogin={(user) => { sessionStorage.setItem('currentUser', user); setCurrentUser(user); }} />
        ) : isLoading ? (
          <div style={{ padding: '2rem', textAlign: 'center', width: '100%', color: 'var(--text-secondary)' }}>Loading project data...</div>
        ) : (
          <>
            <Sidebar
              widgets={availableWidgets}
              onAddWidget={handleAddWidget}
              onDeleteWidget={handleDeleteWidget}
            />
            <div className="workspace-column">
              <Canvas
                widgets={canvasWidgets}
                connections={connections}
                onDropWidget={handleDropToCanvas}
                onRemoveWidget={handleRemoveWidget}
                onMoveWidget={handleMoveWidget}
                onAddConnection={handleAddConnection}
                onRemoveConnection={handleRemoveConnection}
                onShowToast={showToast}
              />
            </div>
          </>
        )}
      </main>

      {toast && (
        <div className={`toast-notification ${toast.type}`}>
          {toast.message}
        </div>
      )}

      {isDeployModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ width: '640px', maxWidth: '95vw', padding: '0' }}>
            <TerminalUI step={deployStep} deployedUrl={deployedUrl} onClose={handleDeployModalClose} restored={isModalRestored} />
          </div>
        </div>
      )}

      {isDestroyModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ width: '640px', maxWidth: '95vw', padding: '0' }}>
            <TerminalUI step={destroyStep} deployedUrl={null} onClose={handleDestroyModalClose} mode="destroy" />
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
