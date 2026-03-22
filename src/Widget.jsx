import React from 'react';

function Widget({ widget, onPortMouseDown, onPortMouseUp, onEditWidget, onRemoveWidget, onMoveWidget }) {

    const handleMouseDown = (e) => {
        // Ignore clicks on buttons, ports, or inputs
        if (e.target.closest('button') || e.target.closest('.port-node') || e.target.closest('input')) {
            return;
        }

        e.stopPropagation();

        const startX = e.clientX;
        const startY = e.clientY;
        const startPos = widget.position;

        const onMouseMove = (moveEvent) => {
            onMoveWidget(widget.instanceId, {
                x: startPos.x + (moveEvent.clientX - startX),
                y: startPos.y + (moveEvent.clientY - startY)
            });
        };

        const onMouseUp = () => {
            window.removeEventListener('mousemove', onMouseMove);
            window.removeEventListener('mouseup', onMouseUp);
        };

        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', onMouseUp);
    };

    return (
        <div
            className="canvas-widget glass-panel"
            style={{
                left: widget.position.x,
                top: widget.position.y,
                cursor: 'grab'
            }}
            id={`widget-${widget.instanceId}`}
            onMouseDown={handleMouseDown}
        >
            <div className="widget-header">
                <div className="widget-title">
                    <span className="widget-icon">📦</span>
                    <h3>{widget.name}</h3>
                </div>
                <div className="widget-actions" style={{ display: 'flex', gap: '4px' }}>
                    <button
                        className="edit-icon-btn widget-edit-btn"
                        onClick={(e) => { e.stopPropagation(); onEditWidget(widget.instanceId); }}
                        title="Edit Widget Instance"
                    >
                        ⚙️
                    </button>
                    <button
                        className="edit-icon-btn widget-delete-btn"
                        onClick={(e) => { e.stopPropagation(); onRemoveWidget(widget.instanceId); }}
                        title="Remove Widget"
                    >
                        ➖
                    </button>
                </div>
            </div>
            {(widget.inputs?.length > 0 || widget.outputs?.length > 0) && (
                <div className="widget-ports">
                    <div className="ports-column inputs-column">
                        {widget.inputs?.map(input => (
                            <div key={input.id} className="port-container">
                                <div
                                    className="port-node port-input"
                                    id={`port-${widget.instanceId}-${input.id}`}
                                    onMouseUp={(e) => onPortMouseUp(e, widget.instanceId, input.id, 'input', input.dataType)}
                                    title={`${input.name} (${input.dataType})`}
                                ></div>
                                <span className="port-label">{input.name}</span>
                            </div>
                        ))}
                    </div>
                    <div className="ports-column outputs-column">
                        {widget.outputs?.map(output => (
                            <div key={output.id} className="port-container">
                                <span className="port-label">{output.name}</span>
                                <div
                                    className="port-node port-output"
                                    id={`port-${widget.instanceId}-${output.id}`}
                                    onMouseDown={(e) => onPortMouseDown(e, widget.instanceId, output.id, output.dataType)}
                                    title={`${output.name} (${output.dataType})`}
                                ></div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

export default Widget;
