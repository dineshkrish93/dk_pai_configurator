import React, { useState } from 'react';

function AddWidgetModal({ onSubmit, onCancel }) {
    const [name, setName] = useState('');

    const handleSubmit = (e) => {
        e.preventDefault();
        if (name.trim()) {
            onSubmit(name.trim());
        }
    };

    return (
        <div className="modal-overlay">
            <div className="modal-content glass-panel" style={{ width: '400px' }}>
                <h3>Add New Widget Template</h3>
                <form onSubmit={handleSubmit}>
                    <div className="modal-body" style={{ paddingBottom: '10px' }}>
                        <div className="port-config-row">
                            <input
                                type="text"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Enter widget name..."
                                required
                                autoFocus
                                style={{ fontSize: '1rem', padding: '12px' }}
                            />
                        </div>
                    </div>
                    <div className="modal-actions">
                        <button type="button" onClick={onCancel} className="btn-secondary">Cancel</button>
                        <button type="submit" className="deploy-btn">Add Widget</button>
                    </div>
                </form>
            </div>
        </div>
    );
}

export default AddWidgetModal;
