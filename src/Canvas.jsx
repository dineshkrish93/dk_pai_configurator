import React, { useState, useEffect, useRef } from 'react';
import Widget from './Widget';

function Canvas({ widgets, connections, onDropWidget, onAddConnection, onEditWidget, onRemoveWidget, onRemoveConnection, onMoveWidget, onShowToast }) {
    const [dragConnection, setDragConnection] = useState(null);
    const [renderedConnections, setRenderedConnections] = useState([]);
    const canvasRef = useRef(null);

    // Update line coordinates when widgets or connections change
    useEffect(() => {
        if (!canvasRef.current) return;
        const bounds = canvasRef.current.getBoundingClientRect();

        // Slight delay to allow DOM to render the widgets first
        const timer = setTimeout(() => {
            const updatedLines = connections.map(conn => {
                const fromEl = document.getElementById(`port-${conn.fromInstance}-${conn.fromPort}`);
                const toEl = document.getElementById(`port-${conn.toInstance}-${conn.toPort}`);

                if (!fromEl || !toEl) return null;

                const fromRect = fromEl.getBoundingClientRect();
                const toRect = toEl.getBoundingClientRect();

                return {
                    ...conn,
                    x1: fromRect.left - bounds.left + fromRect.width / 2,
                    y1: fromRect.top - bounds.top + fromRect.height / 2,
                    x2: toRect.left - bounds.left + toRect.width / 2,
                    y2: toRect.top - bounds.top + toRect.height / 2,
                };
            }).filter(Boolean);

            setRenderedConnections(updatedLines);
        }, 50); // Give DOM a moment to settle
        return () => clearTimeout(timer);
    }, [widgets, connections]);

    const handleDragOver = (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
    };

    const handleDrop = (e) => {
        e.preventDefault();
        const widgetId = e.dataTransfer.getData('widgetId');
        if (widgetId) {
            const dropzoneRect = e.currentTarget.getBoundingClientRect();
            const x = e.clientX - dropzoneRect.left;
            const y = e.clientY - dropzoneRect.top;
            onDropWidget(widgetId, { x, y });
        }
    };

    const handlePortMouseDown = (e, instanceId, portId, dataType) => {
        e.stopPropagation();
        if (!canvasRef.current) return;
        const bounds = canvasRef.current.getBoundingClientRect();
        const portRect = e.target.getBoundingClientRect();

        setDragConnection({
            fromInstance: instanceId,
            fromPort: portId,
            dataType: dataType,
            startX: portRect.left - bounds.left + portRect.width / 2,
            startY: portRect.top - bounds.top + portRect.height / 2,
            currentX: e.clientX - bounds.left,
            currentY: e.clientY - bounds.top
        });
    };

    const handleMouseMove = (e) => {
        if (dragConnection && canvasRef.current) {
            const bounds = canvasRef.current.getBoundingClientRect();
            setDragConnection(prev => ({
                ...prev,
                currentX: e.clientX - bounds.left,
                currentY: e.clientY - bounds.top
            }));
        }
    };

    const handleMouseUp = () => {
        if (dragConnection) {
            setDragConnection(null);
        }
    };

    const handlePortMouseUp = (e, instanceId, portId, type, dataType) => {
        e.stopPropagation();
        if (dragConnection) {
            // Type checking
            const srcType = dragConnection.dataType;
            const destType = dataType;

            if (srcType === destType || srcType === 'Any' || destType === 'Any') {
                onAddConnection({
                    id: `conn_${Date.now()} `,
                    fromInstance: dragConnection.fromInstance,
                    fromPort: dragConnection.fromPort,
                    toInstance: instanceId,
                    toPort: portId
                });
            } else {
                if (onShowToast) {
                    onShowToast(`Type mismatch: Cannot connect output of type ${srcType} to input of type ${destType}`);
                }
            }
            setDragConnection(null);
        }
    };

    const drawBezier = (x1, y1, x2, y2) => {
        const tangent = Math.max(Math.abs(x2 - x1) / 2, 50);
        return `M ${x1} ${y1} C ${x1 + tangent} ${y1}, ${x2 - tangent} ${y2}, ${x2} ${y2} `;
    };

    return (
        <section className="canvas">
            <div className="canvas-header">
                <h2>Workspace</h2>
            </div>
            <div
                className="canvas-dropzone"
                ref={canvasRef}
                onDragOver={handleDragOver}
                onDrop={handleDrop}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
            >
                <svg className="connections-layer">
                    {renderedConnections.map(conn => (
                        <path
                            key={conn.id}
                            className="connection-line interactable"
                            d={drawBezier(conn.x1, conn.y1, conn.x2, conn.y2)}
                            onClick={() => onRemoveConnection(conn.id)}
                            title="Click to remove connection"
                        />
                    ))}
                    {dragConnection && (
                        <path
                            className="connection-line dragging"
                            d={drawBezier(dragConnection.startX, dragConnection.startY, dragConnection.currentX, dragConnection.currentY)}
                        />
                    )}
                </svg>

                {renderedConnections.map(conn => {
                    const midX = (conn.x1 + conn.x2) / 2;
                    const midY = (conn.y1 + conn.y2) / 2;
                    return (
                        <button
                            key={`del_btn_${conn.id}`}
                            className="delete-connection-btn"
                            style={{ left: midX, top: midY }}
                            onClick={() => onRemoveConnection(conn.id)}
                            title="Disconnect Line"
                        >✕</button>
                    );
                })}

                {widgets.length === 0 && (
                    <div className="empty-state">
                        <p>Drag and drop widgets here</p>
                    </div>
                )}

                {widgets.map((widget) => (
                    <Widget
                        key={widget.instanceId}
                        widget={widget}
                        onPortMouseDown={handlePortMouseDown}
                        onPortMouseUp={handlePortMouseUp}
                        onEditWidget={onEditWidget}
                        onRemoveWidget={onRemoveWidget}
                        onMoveWidget={onMoveWidget}
                    />
                ))}
            </div>
        </section>
    );
}

export default Canvas;
