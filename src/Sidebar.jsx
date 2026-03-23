import React, { useState } from 'react';

function Sidebar({ widgets, onAddWidget, onDeleteWidget }) {
    const [adding, setAdding] = useState(false);
    const [newName, setNewName] = useState('');

    const handleDragStart = (e, widget) => {
        e.dataTransfer.setData('widgetId', widget.id);
        e.dataTransfer.effectAllowed = 'copy';
    };

    const handleConfirmAdd = () => {
        const name = newName.trim();
        if (!name) return;
        onAddWidget(name);
        setNewName('');
        setAdding(false);
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Enter') handleConfirmAdd();
        if (e.key === 'Escape') { setAdding(false); setNewName(''); }
    };

    return (
        <aside className="sidebar">
            <div className="sidebar-header">
                <h2>Widgets</h2>
                {!adding && (
                    <button className="add-widget-btn" onClick={() => setAdding(true)}>
                        <span>+</span> Add Widget
                    </button>
                )}
            </div>
            {adding && (
                <div style={{ padding: '8px 12px', display: 'flex', gap: '6px' }}>
                    <input
                        autoFocus
                        value={newName}
                        onChange={e => setNewName(e.target.value)}
                        onKeyDown={handleKeyDown}
                        placeholder="Widget name..."
                        style={{
                            flex: 1, padding: '5px 8px', borderRadius: '4px',
                            border: '1px solid var(--border-color)',
                            background: 'rgba(255,255,255,0.05)', color: 'var(--text-primary)',
                            fontSize: '13px'
                        }}
                    />
                    <button onClick={handleConfirmAdd} style={{ padding: '5px 10px', borderRadius: '4px', background: 'var(--accent-color)', color: '#fff', border: 'none', cursor: 'pointer', fontSize: '13px' }}>Add</button>
                    <button onClick={() => { setAdding(false); setNewName(''); }} style={{ padding: '5px 8px', borderRadius: '4px', background: 'transparent', color: 'var(--text-secondary)', border: '1px solid var(--border-color)', cursor: 'pointer', fontSize: '13px' }}>✕</button>
                </div>
            )}
            <div className="widget-list">
                {widgets.map(widget => (
                    <div
                        key={widget.id}
                        className="widget-item"
                        draggable
                        onDragStart={(e) => handleDragStart(e, widget)}
                    >
                        <span className="widget-name">{widget.name}</span>
                        <button
                            className="edit-icon-btn"
                            onClick={(e) => { e.stopPropagation(); onDeleteWidget && onDeleteWidget(widget.id); }}
                            title="Delete Widget"
                        >
                            🗑️
                        </button>
                    </div>
                ))}
                {widgets.length === 0 && !adding && (
                    <p className="sidebar-empty">No widgets available. Add one!</p>
                )}
            </div>
        </aside>
    );
}

export default Sidebar;
