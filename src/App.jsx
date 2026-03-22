import React, { useState } from 'react';
import './App.css';
import Sidebar from './Sidebar';
import Canvas from './Canvas';
import WidgetEditorModal from './WidgetEditorModal';
import ProgressBar from './ProgressBar';
import Login from './Login';

function App() {
  const [currentUser, setCurrentUser] = useState(() => sessionStorage.getItem('currentUser') || null);
  const [availableWidgets, setAvailableWidgets] = useState([]);
  const [canvasWidgets, setCanvasWidgets] = useState([]);
  const [connections, setConnections] = useState([]);
  const [toast, setToast] = useState(null);
  const [deployStep, setDeployStep] = useState(1);
  const [isLoading, setIsLoading] = useState(true);
  const [lastSavedData, setLastSavedData] = useState(null);
  const [isDeployModalOpen, setIsDeployModalOpen] = useState(false);

  React.useEffect(() => {
    fetch('/api/workspace')
      .then(res => res.json())
      .then(data => {
        const initialWidgets = (data.availableWidgets && data.availableWidgets.length > 0)
          ? data.availableWidgets
          : [{ id: 'w1', name: 'Omniverse Kit App', inputs: [], outputs: [{ id: 'out1', name: 'App Data', dataType: 'Any' }] }];

        setAvailableWidgets(initialWidgets);
        if (data.canvasWidgets) setCanvasWidgets(data.canvasWidgets);
        if (data.connections) setConnections(data.connections);

        setLastSavedData(JSON.stringify({
          availableWidgets: initialWidgets,
          canvasWidgets: data.canvasWidgets || [],
          connections: data.connections || []
        }));
        setIsLoading(false);
      })
      .catch(err => {
        console.error('Failed to load workspace:', err);
        setIsLoading(false);
        const fbWidgets = [{ id: 'w1', name: 'Omniverse Kit App', inputs: [], outputs: [{ id: 'out1', name: 'App Data', dataType: 'Any' }] }];
        setAvailableWidgets(fbWidgets);
        setLastSavedData(JSON.stringify({ availableWidgets: fbWidgets, canvasWidgets: [], connections: [] }));
        showToast('Failed to load local project data.', 'error');
      });
  }, []);

  const currentDataString = JSON.stringify({ availableWidgets, canvasWidgets, connections });
  const hasChanges = lastSavedData !== null && currentDataString !== lastSavedData;

  React.useEffect(() => {
    if (hasChanges && deployStep === 4) {
      setDeployStep(1);
    }
  }, [hasChanges, deployStep]);

  const persistWorkspace = async (newAvailable, newCanvas, newConnections) => {
    try {
      const dataToSave = { availableWidgets: newAvailable, canvasWidgets: newCanvas, connections: newConnections };
      await fetch('/api/workspace', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(dataToSave)
      });
      setLastSavedData(JSON.stringify(dataToSave));
      return true;
    } catch (err) {
      console.error('Failed to persist workspace:', err);
      return false;
    }
  };

  const handleSave = async () => {
    const success = await persistWorkspace(availableWidgets, canvasWidgets, connections);
    if (success) {
      showToast('Workspace saved locally!', 'success');
    } else {
      showToast('Failed to save.', 'error');
    }
    return success;
  };

  // Modal State
  const [editorState, setEditorState] = useState({ isOpen: false, mode: null, widget: null });

  // Sidebar Actions
  const handleOpenAddTemplate = () => {
    setEditorState({ isOpen: true, mode: 'ADD_TEMPLATE', widget: null });
  };

  const handleOpenEditTemplate = (widget) => {
    setEditorState({ isOpen: true, mode: 'EDIT_TEMPLATE', widget });
  };

  const handleDeleteTemplate = (widgetId) => {
    const newAvailable = availableWidgets.filter(w => w.id !== widgetId);
    setAvailableWidgets(newAvailable);
    persistWorkspace(newAvailable, canvasWidgets, connections);
    showToast('Template deleted successfully.', 'success');
  };

  const submitTemplate = (widgetData) => {
    let newAvailable;
    if (editorState.mode === 'ADD_TEMPLATE') {
      newAvailable = [...availableWidgets, { ...widgetData, id: `w_${Date.now()}` }];
    } else if (editorState.mode === 'EDIT_TEMPLATE') {
      newAvailable = availableWidgets.map(w => w.id === widgetData.id ? widgetData : w);
    }
    setAvailableWidgets(newAvailable);
    persistWorkspace(newAvailable, canvasWidgets, connections);
    setEditorState({ isOpen: false, mode: null, widget: null });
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
    setIsDeployModalOpen(true);
    showToast('Deployment initiated. Building template...', 'success');
    
    setTimeout(() => setDeployStep(2), 1500);
    setTimeout(() => setDeployStep(3), 3500);
    setTimeout(() => setDeployStep(4), 5000);
  };

  // Canvas Actions
  const handleDropToCanvas = (widgetId, position) => {
    const template = availableWidgets.find(w => w.id === widgetId);
    if (!template) return;

    // Remove from sidebar
    setAvailableWidgets(prev => prev.filter(w => w.id !== widgetId));

    // Instantiate on canvas directly (deep copy ports to avoid reference mutations)
    const newCanvasWidget = {
      ...template,
      instanceId: `inst_${Date.now()}`,
      position,
      inputs: JSON.parse(JSON.stringify(template.inputs || [])),
      outputs: JSON.parse(JSON.stringify(template.outputs || []))
    };

    setCanvasWidgets(prev => [...prev, newCanvasWidget]);
  };

  const handleOpenEditInstance = (instanceId) => {
    const instance = canvasWidgets.find(w => w.instanceId === instanceId);
    if (instance) {
      setEditorState({ isOpen: true, mode: 'EDIT_INSTANCE', widget: instance });
    }
  };

  const handleRemoveWidget = (instanceId) => {
    const widgetToRemove = canvasWidgets.find(w => w.instanceId === instanceId);
    
    setCanvasWidgets(prev => prev.filter(w => w.instanceId !== instanceId));
    setConnections(prev => prev.filter(c => c.fromInstance !== instanceId && c.toInstance !== instanceId));
    
    if (widgetToRemove) {
      const { instanceId: removedInstId, position, ...templateData } = widgetToRemove;
      setAvailableWidgets(prev => [...prev, templateData]);
    }

    showToast('Widget removed from workspace.', 'success');
  };

  const handleMoveWidget = (instanceId, newPosition) => {
    setCanvasWidgets(prev => prev.map(w =>
      w.instanceId === instanceId ? { ...w, position: newPosition } : w
    ));
  };

  const submitInstance = (widgetData) => {
    setCanvasWidgets(prev => prev.map(w => w.instanceId === widgetData.instanceId ? widgetData : w));

    // Validate bindings
    setConnections(prevConnections => {
      let prunedCount = 0;
      const nextConnections = prevConnections.filter(conn => {
        // If this connection doesn't involve the edited widget, keep it.
        if (conn.fromInstance !== widgetData.instanceId && conn.toInstance !== widgetData.instanceId) return true;

        let srcPort, destPort;
        if (conn.fromInstance === widgetData.instanceId) {
          srcPort = widgetData.outputs.find(o => o.id === conn.fromPort);
          const destWidget = canvasWidgets.find(w => w.instanceId === conn.toInstance);
          destPort = destWidget?.inputs.find(i => i.id === conn.toPort);
        } else {
          const srcWidget = canvasWidgets.find(w => w.instanceId === conn.fromInstance);
          srcPort = srcWidget?.outputs.find(o => o.id === conn.fromPort);
          destPort = widgetData.inputs.find(i => i.id === conn.toPort);
        }

        if (!srcPort || !destPort) {
          prunedCount++;
          return false;
        }

        const valid = srcPort.dataType === destPort.dataType || srcPort.dataType === 'Any' || destPort.dataType === 'Any';
        if (!valid) prunedCount++;
        return valid;
      });

      if (prunedCount > 0) {
        showToast(`Removed ${prunedCount} incompatible connection${prunedCount > 1 ? 's' : ''} after edit.`, 'error');
      }
      return nextConnections;
    });

    setEditorState({ isOpen: false, mode: null, widget: null });
  };

  const cancelEditor = () => {
    setEditorState({ isOpen: false, mode: null, widget: null });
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
        <div className="header-actions">
          {currentUser && (
            <span className="user-greeting" style={{ marginRight: '15px', color: 'var(--text-secondary)' }}>
              Welcome, <strong>{currentUser}</strong>
            </span>
          )}
          <button
            className="deploy-btn"
            style={{ marginRight: '10px', background: hasChanges ? 'var(--accent-color)' : 'rgba(99, 102, 241, 0.4)' }}
            onClick={handleSave}
            disabled={!hasChanges}
          >
            Save
          </button>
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
               onClick={() => { sessionStorage.removeItem('currentUser'); setCurrentUser(null); }}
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
              onAddWidget={handleOpenAddTemplate}
              onEditWidget={handleOpenEditTemplate}
              onDeleteWidget={handleDeleteTemplate}
            />
            <div className="workspace-column">
              <Canvas
                widgets={canvasWidgets}
                connections={connections}
                onDropWidget={handleDropToCanvas}
                onEditWidget={handleOpenEditInstance}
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

      {editorState.isOpen && (
        <WidgetEditorModal
          title={
            editorState.mode === 'ADD_TEMPLATE' ? 'Create New Widget' :
              editorState.mode === 'EDIT_TEMPLATE' ? 'Edit Widget Template' : 'Edit Widget Instance'
          }
          initialWidget={editorState.widget}
          onSubmit={editorState.mode === 'EDIT_INSTANCE' ? submitInstance : submitTemplate}
          onCancel={cancelEditor}
        />
      )}

      {isDeployModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content" style={{ width: '800px', maxWidth: '95vw', padding: '30px 0' }}>
            <h3 style={{ textAlign: 'center', marginBottom: '10px', borderBottom: 'none', fontSize: '1.2rem', color: 'var(--text-primary)' }}>
              Deployment Status
            </h3>
            <ProgressBar currentStep={Math.min(deployStep, 3)} />
            {deployStep === 4 && (
              <div className="modal-actions" style={{ justifyContent: 'center', borderTop: 'none', paddingTop: 0, paddingBottom: 0 }}>
                <button className="btn-secondary" onClick={() => setIsDeployModalOpen(false)}>Close</button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
