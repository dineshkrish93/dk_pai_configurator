import React, { useState, useEffect, useRef } from 'react';

const LINE_DELAY = 600;

const DEPLOY_LINES = {
  1: ['Initializing deployment sequence...', 'Building workspace components...'],
  2: ['Preparing deployment manifest...', 'Pushing to GitHub repository...'],
  3: ['Waiting for pod to become ready...'],
  4: ['Deployment complete!'],
};

export default function TerminalUI({ step, deployedUrl, onClose, mode = 'deploy', restored = false }) {
  const [displayedLogs, setDisplayedLogs] = useState(() => {
    // On restore, pre-fill all lines up to (but not including) current step immediately
    if (!restored || mode !== 'deploy' || step <= 1) return [];
    const lines = [];
    for (let s = 1; s < step; s++) lines.push(...(DEPLOY_LINES[s] || []));
    return lines;
  });
  const stateRef = useRef({ queue: [], flushing: false, lastStep: restored ? step - 1 : 0 });
  const flushRef = useRef(null);

  flushRef.current = () => {
    const s = stateRef.current;
    if (s.queue.length === 0) { s.flushing = false; return; }
    s.flushing = true;
    const line = s.queue.shift();
    setDisplayedLogs(prev => [...prev, line]);
    setTimeout(() => flushRef.current(), LINE_DELAY);
  };

  const enqueue = (lines) => {
    stateRef.current.queue.push(...lines);
    if (!stateRef.current.flushing) flushRef.current();
  };

  useEffect(() => {
    let timer;
    if (mode === 'destroy') {
      if (step === 1) {
        stateRef.current = { queue: [], flushing: false, lastStep: 0 };
        setDisplayedLogs([]);
        timer = setTimeout(() => enqueue([
          'Initiating teardown sequence...',
          'Removing deployment manifest...',
        ]), 100);
      } else if (step === 2 && stateRef.current.lastStep < 2) {
        stateRef.current.lastStep = 2;
        enqueue(['Pushing changes to GitHub repository...']);
      } else if (step >= 3 && stateRef.current.lastStep < 3) {
        stateRef.current.lastStep = 3;
        enqueue(['Environment destroyed!']);
      }
    } else {
      if (step === 1) {
        stateRef.current = { queue: [], flushing: false, lastStep: 0 };
        setDisplayedLogs([]);
        timer = setTimeout(() => enqueue(DEPLOY_LINES[1]), 100);
        stateRef.current.lastStep = 1;
      } else if (step === 2 && stateRef.current.lastStep < 2) {
        stateRef.current.lastStep = 2;
        enqueue(DEPLOY_LINES[2]);
      } else if (step === 3 && stateRef.current.lastStep < 3) {
        stateRef.current.lastStep = 3;
        enqueue(DEPLOY_LINES[3]);
      } else if (step >= 4 && stateRef.current.lastStep < 4) {
        stateRef.current.lastStep = 4;
        enqueue(DEPLOY_LINES[4]);
      }
    }
    return () => clearTimeout(timer);
  }, [step, mode]);

  const isComplete = mode === 'destroy' ? step >= 3 : step >= 4;
  const isDestroy = mode === 'destroy';

  return (
    <div className="deploy-log-window">
      <div className="deploy-log-header">
        <div className="terminal-dots">
          <span className="terminal-dot red" />
          <span className="terminal-dot yellow" />
          <span className="terminal-dot green" />
        </div>
        <span className="deploy-log-title">{isDestroy ? 'Teardown' : 'Deployment'}</span>
        {isComplete && !isDestroy && <span className="deploy-log-badge">Live</span>}
        {isComplete && isDestroy && (
          <span className="deploy-log-badge" style={{ background: 'rgba(239,68,68,0.15)', color: '#ef4444', borderColor: 'rgba(239,68,68,0.3)' }}>
            Done
          </span>
        )}
      </div>

      <div className="deploy-log-body">
        {displayedLogs.map((log, idx) => {
          const isActive = !isComplete && idx === displayedLogs.length - 1;
          return (
            <div key={idx} className={`deploy-log-line ${isActive ? 'active' : 'done'}`}>
              <span className="deploy-log-icon">
                {isActive
                  ? <span className="deploy-spinner" />
                  : <span className="deploy-done-dot" />}
              </span>
              <span className="deploy-log-text">{log}</span>
            </div>
          );
        })}

        {isComplete && (
          <div className="deploy-success-section">
            <div className="deploy-success-divider" />
            <div className="deploy-success-row">
              <svg className="deploy-success-check" viewBox="0 0 16 16" fill="none">
                <circle cx="8" cy="8" r="7" stroke={isDestroy ? '#ef4444' : '#10b981'} strokeWidth="1.5" />
                <path d="M5 8l2 2 4-4" stroke={isDestroy ? '#ef4444' : '#10b981'} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              <span className="deploy-success-label">
                {isDestroy ? 'Environment destroyed successfully' : 'Deployed successfully'}
              </span>
            </div>
            {!isDestroy && deployedUrl && (
              <a
                href={deployedUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="deploy-url-card"
              >
                <span className="deploy-url-text">{deployedUrl}</span>
                <span className="deploy-url-arrow">↗</span>
              </a>
            )}
            <div className="deploy-log-actions">
              <button className="deploy-btn" onClick={onClose}>Close</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
