import React, { useState, useEffect } from 'react';

const DATA_TYPES = ['Any', 'String', 'Number', 'Boolean', 'Object', 'Array'];

function WidgetEditorModal({ initialWidget, onSubmit, onCancel, title }) {
    const [name, setName] = useState('');
    const [inputs, setInputs] = useState([]);
    const [outputs, setOutputs] = useState([]);

    useEffect(() => {
        if (initialWidget) {
            setName(initialWidget.name || '');
            setInputs(initialWidget.inputs ? [...initialWidget.inputs] : []);
            setOutputs(initialWidget.outputs ? [...initialWidget.outputs] : []);
        } else {
            setName('');
            setInputs([]);
            setOutputs([]);
        }
    }, [initialWidget]);

    const addPort = (type) => {
        const list = type === 'input' ? inputs : outputs;
        const setList = type === 'input' ? setInputs : setOutputs;
        setList([...list, { id: Date.now().toString(), name: `Port ${list.length + 1}`, dataType: 'Any' }]);
    };

    const updatePort = (type, index, field, value) => {
        const list = type === 'input' ? [...inputs] : [...outputs];
        const setList = type === 'input' ? setInputs : setOutputs;
        list[index][field] = value;
        setList(list);
    };

    const removePort = (type, index) => {
        const list = type === 'input' ? [...inputs] : [...outputs];
        const setList = type === 'input' ? setInputs : setOutputs;
        list.splice(index, 1);
        setList(list);
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        if (name.trim()) {
            onSubmit({
                ...initialWidget,
                name: name.trim(),
                inputs,
                outputs
            });
        }
    };

    const renderPortList = (type, list) => (
        <div className="port-config-section">
            <div className="port-config-header">
                <h4>{type === 'input' ? 'Inputs' : 'Outputs'}</h4>
                <button type="button" onClick={() => addPort(type)} className="btn-small">+ Add</button>
            </div>
            {list.map((port, index) => (
                <div key={port.id} className="port-config-row">
                    <input
                        type="text"
                        value={port.name}
                        onChange={(e) => updatePort(type, index, 'name', e.target.value)}
                        placeholder="Name"
                        required
                    />
                    <select
                        value={port.dataType}
                        onChange={(e) => updatePort(type, index, 'dataType', e.target.value)}
                    >
                        {DATA_TYPES.map(dt => <option key={dt} value={dt}>{dt}</option>)}
                    </select>
                    <button type="button" onClick={() => removePort(type, index)} className="btn-small btn-danger">×</button>
                </div>
            ))}
            {list.length === 0 && <p className="empty-text">No {type}s added.</p>}
        </div>
    );

    return (
        <div className="modal-overlay">
            <div className="modal-content glass-panel" style={{ width: '500px' }}>
                <h3>{title || 'Edit Widget'}</h3>
                <form onSubmit={handleSubmit}>

                    <div className="modal-body">
                        <div className="port-config-section">
                            <h4>Widget Name</h4>
                            <input
                                type="text"
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Enter widget name..."
                                required
                                autoFocus
                                style={{ fontSize: '1rem', padding: '10px', background: 'rgba(0,0,0,0.3)', color: 'white', border: '1px solid var(--border-color)', borderRadius: '6px' }}
                            />
                        </div>

                        {renderPortList('input', inputs)}
                        {renderPortList('output', outputs)}
                    </div>

                    <div className="modal-actions">
                        <button type="button" onClick={onCancel} className="btn-secondary">Cancel</button>
                        <button type="submit" className="deploy-btn">Save Content</button>
                    </div>
                </form>
            </div>
        </div>
    );
}

export default WidgetEditorModal;
