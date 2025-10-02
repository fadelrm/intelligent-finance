

import { useState, useEffect } from 'react';
import { AccessibilitySettings } from '../types';

// FIX: Add missing 'language' property to default settings to match the AccessibilitySettings type.
const defaultSettings: AccessibilitySettings = {
    fontSize: 'medium',
    highContrast: false,
    reduceMotion: false,
    language: 'id',
};

export const useAccessibility = (initialSettings?: AccessibilitySettings) => {
    const [accessibilitySettings, setAccessibilitySettings] = useState<AccessibilitySettings>(initialSettings || defaultSettings);

    useEffect(() => {
        if (initialSettings) {
            setAccessibilitySettings(initialSettings);
        }
    }, [initialSettings]);

    useEffect(() => {
        const root = document.documentElement;
        
        // Font Size
        root.classList.remove('font-small', 'font-large');
        if (accessibilitySettings.fontSize === 'small') {
            root.classList.add('font-small');
        } else if (accessibilitySettings.fontSize === 'large') {
            root.classList.add('font-large');
        }

        // High Contrast
        if (accessibilitySettings.highContrast) {
            root.classList.add('high-contrast');
        } else {
            root.classList.remove('high-contrast');
        }

        // Reduce Motion
        if (accessibilitySettings.reduceMotion) {
            root.classList.add('reduce-motion');
        } else {
            root.classList.remove('reduce-motion');
        }

    }, [accessibilitySettings]);

    return { accessibilitySettings, setAccessibilitySettings };
};
