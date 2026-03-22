import React, { useState, useEffect } from 'react';

const STEPS = [
    'Deployment initiated',
    'Deployment Template Created',
    'Deployment Done'
];

function ProgressBar({ currentStep }) {
    const [renderedWidth, setRenderedWidth] = useState(0);
    const [animatedStep, setAnimatedStep] = useState(1);

    useEffect(() => {
        const targetWidth = Math.max(0, Math.min(100, ((currentStep - 1) / (STEPS.length - 1)) * 100));

        // Delay ensures initial 0% render is painted, so the CSS transition actually triggers!
        const timer = setTimeout(() => {
            setRenderedWidth(targetWidth);
            setAnimatedStep(currentStep);
        }, 100);

        return () => clearTimeout(timer);
    }, [currentStep]);

    return (
        <div className="progress-bar-container">
            <div className="progress-track-bg">
                <div
                    className="progress-fill"
                    style={{ width: `${renderedWidth}%` }}
                />
            </div>
            <div className="progress-steps">
                {STEPS.map((step, index) => {
                    const stepNum = index + 1;
                    const isActive = stepNum <= animatedStep;
                    const isCompleted = stepNum < animatedStep;
                    return (
                        <div key={step} className={`progress-step ${isActive ? 'active' : ''}`}>
                            <div className={`step-circle ${isCompleted ? 'completed' : ''}`}>
                                {isCompleted ? '✓' : stepNum}
                            </div>
                            <span className="step-label">{step}</span>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

export default ProgressBar;
