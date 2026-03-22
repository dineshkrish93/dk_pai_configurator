import React, { useState } from 'react';

const DATA_TYPES = ['Any', 'String', 'Number', 'Boolean', 'Object', 'Array'];

function WidgetConfigModal({ widget, position, onSubmit, onCancel }) {
    const [inputs, setInputs] = useState([]);
    const [outputs, setOutputs] = useState([]);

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
        onSubmit({ inputs, outputs });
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
            <div className="modal-content glass-panel">
                <h3>Configure: {widget.name}</h3>
                <form onSubmit={handleSubmit}>

                    <div className="modal-body">
                        {renderPortList('input', inputs)}
                        {renderPortList('output', outputs)}
                    </div>

                    <div className="modal-actions">
                        <button type="button" onClick={onCancel} className="btn-secondary">Cancel</button>
                        <button type="submit" className="deploy-btn">Place Widget</button>
                    </div>
                </form>
            </div>
        </div>
    );
}

export default WidgetConfigModal;
