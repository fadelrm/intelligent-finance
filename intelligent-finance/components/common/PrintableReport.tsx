import React from 'react';

interface PrintableReportProps {
    children: React.ReactNode;
    themeColor: string;
}

export const PrintableReport: React.FC<PrintableReportProps> = ({ children, themeColor }) => {
    // This component uses inline styles to ensure they are captured by html2canvas
    // without relying on external stylesheets that might not be loaded.
    const styles: { [key: string]: React.CSSProperties } = {
        container: {
            fontFamily: 'Helvetica, Arial, sans-serif',
            color: '#333',
            fontSize: '10pt',
            lineHeight: 1.5,
        },
        table: {
            width: '100%',
            borderCollapse: 'collapse',
        },
        // The children passed in will be a table, so we need to style its descendants
        // We will apply styles via a wrapper div and CSS selectors in a <style> tag
    };

    const dynamicStyles = `
        .printable-content-wrapper table {
            width: 100%;
            border-collapse: collapse;
        }
        .printable-content-wrapper th, .printable-content-wrapper td {
            text-align: left;
            padding: 8px 6px;
            font-size: 9pt;
            vertical-align: top;
        }
        .printable-content-wrapper tr {
            border-bottom: 1px solid #eee;
        }
        .printable-content-wrapper td:last-child {
            text-align: right;
            font-family: 'Courier New', Courier, monospace;
        }
        .printable-content-wrapper tr[data-header="true"] td {
            font-weight: bold;
            color: ${themeColor};
            font-size: 11pt;
            border-bottom: 2px solid ${themeColor};
            padding-top: 12px;
            padding-bottom: 6px;
        }
        .printable-content-wrapper tr[data-total="true"] td {
            font-weight: bold;
            border-top: 1px solid #666;
        }
        .printable-content-wrapper tr[data-grand-total="true"] {
            background-color: #f0f0f0;
        }
        .printable-content-wrapper tr[data-grand-total="true"] td {
            font-weight: bold;
            border-top: 2px solid #333;
            border-bottom: 2px solid #333;
            font-size: 10pt;
        }
    `;

    return (
        <div style={styles.container}>
            <style>{dynamicStyles}</style>
            <div className="printable-content-wrapper">
                {children}
            </div>
        </div>
    );
};
