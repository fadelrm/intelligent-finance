import jsPDF from 'jspdf';
import html2canvas from 'html2canvas';
import React from 'react';
import ReactDOM from 'react-dom/client';
import { PdfExportOptions, PdfExportBranding } from '../types';
import { ReportData } from '../components/Reports';
import { PrintableReport } from '../components/common/PrintableReport';

const A4_WIDTH_PT = 595.28;
const A4_HEIGHT_PT = 841.89;
const MARGIN_PT = 40;

const addCoverPage = (doc: jsPDF, options: PdfExportOptions, businessName: string, period: { start: string, end: string }) => {
    doc.setFillColor(options.branding.themeColor);
    doc.rect(0, 0, A4_WIDTH_PT, A4_HEIGHT_PT / 4, 'F');
    
    if (options.branding.logoDataUrl) {
        try {
             doc.addImage(options.branding.logoDataUrl, 'PNG', MARGIN_PT, MARGIN_PT, 80, 80);
        } catch (e) {
            console.error("Error adding logo to PDF:", e);
        }
    }
    
    doc.setFontSize(28);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor('#333333');
    doc.text(options.reportTitle, A4_WIDTH_PT / 2, A4_HEIGHT_PT / 2 - 60, { align: 'center' });

    doc.setFontSize(16);
    doc.setFont('helvetica', 'normal');
    doc.text(`For ${businessName}`, A4_WIDTH_PT / 2, A4_HEIGHT_PT / 2 - 30, { align: 'center' });
    doc.text(`Period: ${period.start} to ${period.end}`, A4_WIDTH_PT / 2, A4_HEIGHT_PT / 2 - 10, { align: 'center' });

    if(options.preparedFor) doc.text(`Prepared for: ${options.preparedFor}`, A4_WIDTH_PT / 2, A4_HEIGHT_PT / 2 + 30, { align: 'center' });
    if(options.preparedBy) doc.text(`Prepared by: ${options.preparedBy}`, A4_WIDTH_PT / 2, A4_HEIGHT_PT / 2 + 50, { align: 'center' });

    doc.setFontSize(10);
    doc.setTextColor('#888888');
    doc.text(`Generated on: ${new Date().toLocaleDateString()}`, A4_WIDTH_PT / 2, A4_HEIGHT_PT - MARGIN_PT, { align: 'center' });
};

const addHeaderAndFooter = (doc: jsPDF, pageNumber: number, totalPages: number, businessName: string, themeColor: string) => {
    doc.setFontSize(8);
    doc.setTextColor(themeColor);
    doc.text(businessName, MARGIN_PT, MARGIN_PT / 2, { align: 'left' });
    
    doc.setTextColor('#333333');
    doc.text(`Page ${pageNumber} of ${totalPages}`, A4_WIDTH_PT - MARGIN_PT, A4_HEIGHT_PT - MARGIN_PT / 2, { align: 'right' });
};

const renderComponentToCanvas = async (component: React.ReactNode, themeColor: string): Promise<HTMLCanvasElement> => {
    return new Promise((resolve, reject) => {
        const container = document.createElement('div');
        container.style.position = 'absolute';
        container.style.left = '-9999px';
        container.style.width = `${A4_WIDTH_PT * 1.25}px`; // Render slightly larger for better quality
        container.style.padding = '20px';
        container.style.backgroundColor = 'white';
        document.body.appendChild(container);

        const root = ReactDOM.createRoot(container);
        // FIX: Replaced JSX with React.createElement to avoid syntax errors in a .ts file.
        root.render(
            React.createElement(
                React.StrictMode,
                null,
                React.createElement(
                    PrintableReport,
                    // FIX: Pass children inside the props object to satisfy TypeScript.
                    { themeColor: themeColor, children: component }
                )
            )
        );
        
        // Allow time for component to render fully
        setTimeout(() => {
            html2canvas(container, {
                scale: 2, // Higher scale for better resolution
                useCORS: true,
                logging: false,
            }).then(canvas => {
                root.unmount();
                document.body.removeChild(container);
                resolve(canvas);
            }).catch(error => {
                root.unmount();
                document.body.removeChild(container);
                reject(error);
            });
        }, 500);
    });
};

export const pdfService = {
    async generatePdf(reports: ReportData[], options: PdfExportOptions, businessName: string, period: { start: string, end: string }) {
        const doc = new jsPDF({
            orientation: options.orientation,
            unit: 'pt',
            format: 'a4'
        });

        // 1. Add Cover Page
        addCoverPage(doc, options, businessName, period);

        // 2. Add Report Pages
        for (const report of reports) {
            doc.addPage();
            
            const canvas = await renderComponentToCanvas(report.component, options.branding.themeColor);
            const imgData = canvas.toDataURL('image/png');
            const contentWidth = A4_WIDTH_PT - (MARGIN_PT * 2);
            const contentHeight = (canvas.height * contentWidth) / canvas.width;
            
            doc.setFontSize(18);
            doc.setFont('helvetica', 'bold');
            doc.setTextColor(options.branding.themeColor);
            doc.text(report.title, MARGIN_PT, MARGIN_PT);

            doc.addImage(imgData, 'PNG', MARGIN_PT, MARGIN_PT + 20, contentWidth, contentHeight);
        }
        
        // 3. Add Page Numbers and Headers
        const totalPages = doc.getNumberOfPages();
        for (let i = 2; i <= totalPages; i++) {
            doc.setPage(i);
            addHeaderAndFooter(doc, i - 1, totalPages - 1, businessName, options.branding.themeColor);
        }

        // 4. Save the PDF
        doc.save(`${businessName}_Financial_Report_${period.start}_to_${period.end}.pdf`);
    }
};