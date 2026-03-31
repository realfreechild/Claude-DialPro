import React, { useState, useRef } from 'react';
import { Upload, FileSpreadsheet, Check, AlertCircle } from 'lucide-react';
import { api } from '../../api/client';

const FIELD_OPTIONS = [
  { value: '', label: '-- Skip --' },
  { value: 'first_name', label: 'First Name' },
  { value: 'last_name', label: 'Last Name' },
  { value: 'phone', label: 'Phone' },
  { value: 'phone2', label: 'Phone 2' },
  { value: 'email', label: 'Email' },
  { value: 'address', label: 'Address' },
  { value: 'city', label: 'City' },
  { value: 'state', label: 'State' },
  { value: 'zip', label: 'ZIP' },
  { value: 'dob', label: 'Date of Birth' },
  { value: 'age', label: 'Age' },
  { value: 'gender', label: 'Gender' },
  { value: 'source', label: 'Source' },
];

export default function ImportPage({ onComplete }) {
  const [step, setStep] = useState('upload'); // upload, map, confirm, done
  const [fileData, setFileData] = useState(null);
  const [mapping, setMapping] = useState({});
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef();

  const handleFile = async (file) => {
    if (!file) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.uploadFile(file);
      setFileData(data);

      // Auto-detect mapping
      const autoMap = {};
      for (const col of data.columns) {
        const lower = col.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (lower.includes('first') && lower.includes('name')) autoMap.first_name = col;
        else if (lower.includes('last') && lower.includes('name')) autoMap.last_name = col;
        else if (lower === 'firstname') autoMap.first_name = col;
        else if (lower === 'lastname') autoMap.last_name = col;
        else if (lower === 'phone' || lower === 'phone1' || lower === 'phonenumber') autoMap.phone = col;
        else if (lower === 'phone2' || lower === 'altphone') autoMap.phone2 = col;
        else if (lower === 'email' || lower === 'emailaddress') autoMap.email = col;
        else if (lower === 'address' || lower === 'streetaddress' || lower === 'street') autoMap.address = col;
        else if (lower === 'city') autoMap.city = col;
        else if (lower === 'state') autoMap.state = col;
        else if (lower === 'zip' || lower === 'zipcode' || lower === 'postalcode') autoMap.zip = col;
        else if (lower === 'dob' || lower === 'dateofbirth' || lower === 'birthdate') autoMap.dob = col;
        else if (lower === 'age') autoMap.age = col;
        else if (lower === 'gender' || lower === 'sex') autoMap.gender = col;
        else if (lower === 'source' || lower === 'leadsource') autoMap.source = col;
      }
      setMapping(autoMap);
      setStep('map');
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    handleFile(file);
  };

  const confirmImport = async () => {
    if (!mapping.first_name || !mapping.last_name || !mapping.phone) {
      setError('First Name, Last Name, and Phone are required mappings.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res = await api.confirmImport(fileData.all_data, mapping);
      setResult(res);
      setStep('done');
    } catch (err) {
      setError(err.message);
    }
    setLoading(false);
  };

  return (
    <>
      <div className="page-header">
        <h1>Import Leads</h1>
      </div>
      <div className="page-body">
        {error && (
          <div style={{ padding: '12px 16px', background: 'var(--red-bg)', border: '1px solid var(--red)', borderRadius: 'var(--radius)', marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertCircle size={16} style={{ color: 'var(--red)' }} />
            <span className="text-sm">{error}</span>
          </div>
        )}

        {step === 'upload' && (
          <div
            className={`dropzone ${dragOver ? 'dragover' : ''}`}
            onClick={() => fileRef.current?.click()}
            onDragOver={e => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={handleDrop}
          >
            <Upload size={40} style={{ color: 'var(--accent)', marginBottom: 16 }} />
            <h3 style={{ marginBottom: 8 }}>Drop your CSV or Excel file here</h3>
            <p className="text-muted text-sm">or click to browse. Supports .csv, .xlsx, .xls files.</p>
            <input ref={fileRef} type="file" accept=".csv,.xlsx,.xls,.tsv" style={{ display: 'none' }} onChange={e => handleFile(e.target.files[0])} />
          </div>
        )}

        {step === 'map' && fileData && (
          <div>
            <div className="card mb-4">
              <div className="flex items-center gap-3 mb-4">
                <FileSpreadsheet size={20} style={{ color: 'var(--accent)' }} />
                <div>
                  <div className="text-sm" style={{ fontWeight: 600 }}>{fileData.total_rows} rows found</div>
                  <div className="text-xs text-muted">{fileData.columns.length} columns detected</div>
                </div>
              </div>

              <h3 style={{ fontSize: 14, marginBottom: 12 }}>Map Columns to Fields</h3>
              <p className="text-sm text-muted mb-4">Match your spreadsheet columns to the appropriate lead fields. Fields marked with * are required.</p>

              <div className="flex flex-col gap-2">
                {FIELD_OPTIONS.filter(f => f.value).map(field => (
                  <div key={field.value} className="mapping-row">
                    <label style={{ fontWeight: ['first_name', 'last_name', 'phone'].includes(field.value) ? 600 : 400 }}>
                      {field.label} {['first_name', 'last_name', 'phone'].includes(field.value) ? '*' : ''}
                    </label>
                    <select className="select" style={{ flex: 1 }} value={mapping[field.value] || ''} onChange={e => setMapping(m => ({ ...m, [field.value]: e.target.value || undefined }))}>
                      <option value="">-- Skip --</option>
                      {fileData.columns.map(col => <option key={col} value={col}>{col}</option>)}
                    </select>
                  </div>
                ))}
              </div>
            </div>

            {/* Preview */}
            <div className="card mb-4">
              <h3 style={{ fontSize: 14, marginBottom: 12 }}>Preview (first 5 rows)</h3>
              <div className="table-wrapper">
                <table>
                  <thead>
                    <tr>
                      {fileData.columns.map(col => <th key={col}>{col}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {fileData.preview.map((row, i) => (
                      <tr key={i} style={{ cursor: 'default' }}>
                        {fileData.columns.map(col => <td key={col}>{String(row[col] ?? '')}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="flex gap-3">
              <button className="btn btn-secondary" onClick={() => { setStep('upload'); setFileData(null); setMapping({}); }}>Back</button>
              <button className="btn btn-primary" onClick={confirmImport} disabled={loading}>
                {loading ? 'Importing...' : `Import ${fileData.total_rows} Leads`}
              </button>
            </div>
          </div>
        )}

        {step === 'done' && result && (
          <div className="text-center" style={{ padding: '60px 20px' }}>
            <Check size={48} style={{ color: 'var(--green)', margin: '0 auto 16px', display: 'block' }} />
            <h3 style={{ marginBottom: 8 }}>Import Complete</h3>
            <p className="text-sm" style={{ marginBottom: 4 }}>
              <span style={{ color: 'var(--green)', fontWeight: 600 }}>{result.imported}</span> leads imported successfully
            </p>
            {result.skipped > 0 && (
              <p className="text-sm text-muted">{result.skipped} rows skipped (duplicates or missing data)</p>
            )}
            <div className="flex gap-3 mt-4" style={{ justifyContent: 'center' }}>
              <button className="btn btn-secondary" onClick={() => { setStep('upload'); setFileData(null); setMapping({}); setResult(null); }}>Import More</button>
              <button className="btn btn-primary" onClick={onComplete}>View Leads</button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
