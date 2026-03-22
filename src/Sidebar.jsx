import React from 'react';

function Sidebar({ widgets, onAddWidget, onEditWidget, onDeleteWidget }) {
    const handleDragStart = (e, widget) => {
        e.dataTransfer.setData('widgetId', widget.id);
        e.dataTransfer.effectAllowed = 'copy';
    };

    return (
        <aside className="sidebar">
            <div className="sidebar-header">
                <h2>Widgets</h2>
                <button className="add-widget-btn" onClick={onAddWidget}>
                    <span>+</span> Add Widget
                </button>
            </div>
            <div className="widget-list">
                {widgets.map(widget => (
                    <div
                        key={widget.id}
                        className="widget-item"
                        draggable
                        onDragStart={(e) => handleDragStart(e, widget)}
                    >
                        <span className="widget-name">{widget.name}</span>
                        <div className="widget-actions" style={{ display: 'flex', gap: '4px' }}>
                            <button
                                className="edit-icon-btn"
                                onClick={(e) => { e.stopPropagation(); onEditWidget(widget); }}
                                title="Edit Widget Template"
                            >
                                ⚙️
                            </button>
                            <button
                                className="edit-icon-btn"
                                onClick={(e) => { e.stopPropagation(); onDeleteWidget && onDeleteWidget(widget.id); }}
                                title="Delete Widget Template"
                            >
                                🗑️
                            </button>
                        </div>
                    </div>
                ))}
                {widgets.length === 0 && (
                    <p className="sidebar-empty">No widgets available. Add one!</p>
                )}
            </div>
        </aside>
    );
}

export default Sidebar;
