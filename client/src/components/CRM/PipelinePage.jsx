import React, { useState, useEffect, useCallback } from 'react';
import { RefreshCw } from 'lucide-react';
import { api } from '../../api/client';

const STAGES = ['New', 'Contacted', 'Quoted', 'Application', 'Closed', 'Lost'];
const STAGE_COLORS = { New: 'var(--accent)', Contacted: 'var(--yellow)', Quoted: 'var(--purple)', Application: 'var(--orange)', Closed: 'var(--green)', Lost: 'var(--red)' };

export default function PipelinePage() {
  const [leadsByStage, setLeadsByStage] = useState({});
  const [selectedLead, setSelectedLead] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    try {
      const grouped = {};
      for (const stage of STAGES) {
        const data = await api.getLeads({ pipeline_stage: stage, per_page: 100 });
        grouped[stage] = data.leads;
      }
      setLeadsByStage(grouped);
    } catch (err) { console.error(err); }
    setLoading(false);
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const moveLead = async (leadId, newStage) => {
    try {
      await api.updateLead(leadId, { pipeline_stage: newStage });
      fetchAll();
      setSelectedLead(null);
    } catch (err) { console.error(err); }
  };

  return (
    <>
      <div className="page-header">
        <h1>Pipeline</h1>
        <button className="btn btn-secondary" onClick={fetchAll}><RefreshCw size={16} /> Refresh</button>
      </div>
      <div className="page-body" style={{ overflow: 'auto' }}>
        <div className="pipeline-board">
          {STAGES.map(stage => (
            <div key={stage} className="pipeline-column">
              <div className="pipeline-header" style={{ borderBottom: `2px solid ${STAGE_COLORS[stage]}` }}>
                <span>{stage}</span>
                <span className="pipeline-count">{leadsByStage[stage]?.length || 0}</span>
              </div>
              <div className="pipeline-cards">
                {(leadsByStage[stage] || []).map(lead => (
                  <div key={lead.id} className="pipeline-card" onClick={() => setSelectedLead({ ...lead, stage })}>
                    <div className="pipeline-card-name">{lead.first_name} {lead.last_name}</div>
                    <div className="pipeline-card-phone">{lead.phone}</div>
                    {lead.source && <div className="text-xs text-muted mt-2">{lead.source}</div>}
                  </div>
                ))}
                {(!leadsByStage[stage] || leadsByStage[stage].length === 0) && (
                  <div className="text-center text-muted text-xs" style={{ padding: 20 }}>No leads</div>
                )}
              </div>
            </div>
          ))}
        </div>

        {/* Move Lead Modal */}
        {selectedLead && (
          <div className="modal-overlay" onClick={() => setSelectedLead(null)}>
            <div className="modal" onClick={e => e.stopPropagation()} style={{ minWidth: 400 }}>
              <div className="modal-header">
                <h2>{selectedLead.first_name} {selectedLead.last_name}</h2>
                <button className="btn btn-icon btn-secondary" onClick={() => setSelectedLead(null)}>&times;</button>
              </div>
              <div className="text-sm mb-2" style={{ color: 'var(--accent)' }}>{selectedLead.phone}</div>
              {selectedLead.email && <div className="text-sm text-muted mb-4">{selectedLead.email}</div>}
              <div className="form-group">
                <label>Move to Stage</label>
                <div className="flex flex-col gap-2 mt-2">
                  {STAGES.filter(s => s !== selectedLead.pipeline_stage).map(stage => (
                    <button key={stage} className="btn btn-secondary w-full" style={{ justifyContent: 'flex-start' }} onClick={() => moveLead(selectedLead.id, stage)}>
                      <div style={{ width: 8, height: 8, borderRadius: '50%', background: STAGE_COLORS[stage] }} />
                      {stage}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
