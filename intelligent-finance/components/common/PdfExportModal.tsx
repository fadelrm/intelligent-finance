import React, { useState, useEffect } from 'react';
import { PdfExportOptions } from '../../types';
import type { ReportData } from '../Reports';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { XIcon, UploadIcon, CheckCircleIcon, PaletteIcon } from './icons';
import { Loading } from './Loading';

interface PdfExportModalProps {
    isOpen: boolean;
    isGenerating: boolean;
    onClose: () => void;
    onGenerate: (options: PdfExportOptions) => void;
    availableReports: ReportData[];
}

const BRANDING_PRESETS = [
    {
        id: 'default',
        name: 'Default Blue',
        themeColor: '#3b82f6',
        logoDataUrl: null,
        description: 'Clean blue theme'
    },
    {
        id: 'professional',
        name: 'Professional Green',
        themeColor: '#059669',
        logoDataUrl: null,
        description: 'Corporate green theme'
    },
    {
        id: 'elegant',
        name: 'Elegant Purple',
        themeColor: '#7c3aed',
        logoDataUrl: null,
        description: 'Sophisticated purple theme'
    },
    {
        id: 'warm',
        name: 'Warm Orange',
        themeColor: '#ea580c',
        logoDataUrl: null,
        description: 'Friendly orange theme'
    },
    {
        id: 'minimal',
        name: 'Minimal Gray',
        themeColor: '#6b7280',
        logoDataUrl: null,
        description: 'Clean gray theme'
    }
];

export const PdfExportModal: React.FC<PdfExportModalProps> = ({
    isOpen, isGenerating, onClose, onGenerate, availableReports
}) => {
    const modalRef = useFocusTrap(isOpen);
    
    const [options, setOptions] = useState<Omit<PdfExportOptions, 'reportsToInclude'>>({
        branding: { themeColor: '#3b82f6' },
        reportTitle: 'Complete Financial Statement',
        preparedFor: '',
        preparedBy: '',
        orientation: 'portrait'
    });
    
    const [selectedReports, setSelectedReports] = useState<Set<string>>(() => new Set(availableReports.map(r => r.id)));
    const [selectedPreset, setSelectedPreset] = useState<string>('default');

    const handleBrandingChange = (field: keyof PdfExportOptions['branding'], value: any) => {
        setOptions(prev => ({ ...prev, branding: { ...prev.branding, [field]: value } }));
    };

    const applyPreset = (presetId: string) => {
        const preset = BRANDING_PRESETS.find(p => p.id === presetId);
        if (preset) {
            setSelectedPreset(presetId);
            setOptions(prev => ({
                ...prev,
                branding: {
                    ...prev.branding,
                    themeColor: preset.themeColor,
                    logoDataUrl: preset.logoDataUrl || prev.branding.logoDataUrl
                }
            }));
        }
    };

    const handleOptionChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        setOptions(prev => ({ ...prev, [name]: value }));
    };
    
    const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file && file.type.startsWith('image/')) {
            const reader = new FileReader();
            reader.onloadend = () => {
                handleBrandingChange('logoDataUrl', reader.result as string);
            };
            reader.readAsDataURL(file);
        }
    };
    
    const handleReportSelection = (id: string) => {
        const newSelection = new Set(selectedReports);
        if (newSelection.has(id)) newSelection.delete(id);
        else newSelection.add(id);
        setSelectedReports(newSelection);
    };

    const handleGenerateClick = () => {
        if (selectedReports.size === 0) {
            alert('Please select at least one report to include.');
            return;
        }
        onGenerate({ ...options, reportsToInclude: Array.from(selectedReports) });
    };

    if (!isOpen) return null;
    const inputClass = "w-full bg-white dark:bg-neutral-700 border border-neutral-300 dark:border-neutral-600 rounded-md py-2 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500";
    const themeColors = [
        { name: 'Blue', value: '#3b82f6' }, { name: 'Green', value: '#22c55e' },
        { name: 'Red', value: '#ef4444' }, { name: 'Purple', value: '#8b5cf6' },
        { name: 'Teal', value: '#14b8a6' }, { name: 'Gray', value: '#6b7280' },
    ];

    return (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
            <div ref={modalRef} className="bg-white dark:bg-neutral-800 rounded-lg shadow-xl w-full max-w-2xl flex flex-col max-h-[90vh]">
                <div className="p-6 flex justify-between items-center border-b dark:border-neutral-700">
                    <h3 className="text-xl font-semibold">Export Financial Report</h3>
                    <button onClick={onClose} disabled={isGenerating}><XIcon className="h-5 w-5"/></button>
                </div>
                {isGenerating ? (
                    <div className="flex-1 flex items-center justify-center p-12">
                         <Loading text="Generating your PDF... This may take a moment." />
                    </div>
                ) : (
                    <>
                        <div className="flex-1 p-6 grid grid-cols-1 md:grid-cols-2 gap-8 overflow-y-auto">
                            {/* Left Column: Content Selection */}
                            <div className="space-y-4">
                                <h4 className="font-semibold">1. Select Content</h4>
                                <div className="space-y-2">
                                    {availableReports.map(report => (
                                        <div key={report.id} className="flex items-center">
                                            <input type="checkbox" id={`report-${report.id}`} checked={selectedReports.has(report.id)} onChange={() => handleReportSelection(report.id)} className="h-4 w-4 rounded" />
                                            <label htmlFor={`report-${report.id}`} className="ml-3 text-sm">{report.title}</label>
                                        </div>
                                    ))}
                                </div>
                                <h4 className="font-semibold pt-4">2. Document Info</h4>
                                <div className="space-y-3">
                                    <div><label className="text-sm font-medium">Report Title</label><input type="text" name="reportTitle" value={options.reportTitle} onChange={handleOptionChange} className={`mt-1 ${inputClass}`} /></div>
                                    <div><label className="text-sm font-medium">Prepared For (Optional)</label><input type="text" name="preparedFor" value={options.preparedFor} onChange={handleOptionChange} className={`mt-1 ${inputClass}`} /></div>
                                    <div><label className="text-sm font-medium">Prepared By (Optional)</label><input type="text" name="preparedBy" value={options.preparedBy} onChange={handleOptionChange} className={`mt-1 ${inputClass}`} /></div>
                                </div>
                            </div>
                            {/* Right Column: Branding & Layout */}
                            <div className="space-y-4">
                                 <h4 className="font-semibold">3. Branding</h4>
                                 
                                 {/* Branding Presets */}
                                 <div>
                                     <label className="text-sm font-medium mb-2 block">Theme Presets</label>
                                     <div className="grid grid-cols-2 gap-2">
                                         {BRANDING_PRESETS.map(preset => (
                                             <button
                                                 key={preset.id}
                                                 onClick={() => applyPreset(preset.id)}
                                                 className={`p-3 rounded-lg border text-left transition-colors ${
                                                     selectedPreset === preset.id 
                                                         ? 'border-primary-500 bg-primary-50 dark:bg-primary-900/20' 
                                                         : 'border-neutral-200 dark:border-neutral-700 hover:border-neutral-300 dark:hover:border-neutral-600'
                                                 }`}
                                             >
                                                 <div className="flex items-center gap-2 mb-1">
                                                     <div 
                                                         className="w-4 h-4 rounded-full border-2 border-white shadow-sm" 
                                                         style={{ backgroundColor: preset.themeColor }}
                                                     />
                                                     <span className="text-sm font-medium">{preset.name}</span>
                                                 </div>
                                                 <p className="text-xs text-neutral-500">{preset.description}</p>
                                             </button>
                                         ))}
                                     </div>
                                 </div>

                                <div className="flex items-center gap-4">
                                    <div className="w-24 h-24 bg-neutral-100 dark:bg-neutral-700 rounded-md flex items-center justify-center">
                                        {options.branding.logoDataUrl ? <img src={options.branding.logoDataUrl} alt="Logo Preview" className="max-w-full max-h-full object-contain" /> : <span className="text-xs text-neutral-500">Logo</span>}
                                    </div>
                                    <div>
                                        <input type="file" id="logo-upload" onChange={handleLogoUpload} accept="image/png, image/jpeg" className="hidden"/>
                                        <label htmlFor="logo-upload" className="cursor-pointer text-sm flex items-center gap-2 px-3 py-2 bg-white dark:bg-neutral-700 border rounded-md"><UploadIcon className="h-4 w-4"/> Upload Logo</label>
                                        <p className="text-xs text-neutral-500 mt-1">PNG or JPG, max 1MB.</p>
                                    </div>
                                </div>
                                <div>
                                    <label className="text-sm font-medium">Theme Color</label>
                                    <div className="mt-2 flex flex-wrap gap-2">
                                        {themeColors.map(color => (
                                            <button key={color.name} onClick={() => handleBrandingChange('themeColor', color.value)} className="h-8 w-8 rounded-full relative" style={{ backgroundColor: color.value }} title={color.name}>
                                                 {options.branding.themeColor === color.value && <CheckCircleIcon className="h-5 w-5 text-white absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2"/>}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                 <h4 className="font-semibold pt-4">4. Layout</h4>
                                 <div>
                                    <label className="text-sm font-medium">Orientation</label>
                                    <select name="orientation" value={options.orientation} onChange={handleOptionChange} className={`mt-1 ${inputClass}`}>
                                        <option value="portrait">Portrait</option><option value="landscape">Landscape</option>
                                    </select>
                                 </div>
                            </div>
                        </div>
                        <div className="p-4 bg-neutral-50 dark:bg-neutral-900/50 flex justify-end gap-2">
                            <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium text-neutral-700 bg-white dark:bg-neutral-700 border rounded-md">Cancel</button>
                            <button type="button" onClick={handleGenerateClick} className="px-4 py-2 text-sm font-medium text-white bg-primary-600 rounded-md">Generate PDF</button>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
};
