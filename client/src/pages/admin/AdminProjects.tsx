import React, { useState, useEffect } from 'react';
import { api } from '../../services/api';
import { Project, ProjectVariant } from '../../types';
import { Plus, Edit, Trash2, Wrench, Layers, Upload, Check } from 'lucide-react';

export const AdminProjects: React.FC = () => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<any>(null);
  const [variantModalProject, setVariantModalProject] = useState<Project | null>(null);
  const [variants, setVariants] = useState<ProjectVariant[]>([]);
  const [variantsLoading, setVariantsLoading] = useState(false);
  const [savingVariantId, setSavingVariantId] = useState<string | null>(null);

  const openVariantModal = async (proj: Project) => {
    setVariantModalProject(proj);
    try {
      setVariantsLoading(true);
      const res = await api.projects.adminGetVariants(proj.slug);
      setVariants(res.variants || []);
    } catch (err: any) {
      alert(err.message || 'Failed to load project variants');
    } finally {
      setVariantsLoading(false);
    }
  };

  const handleSaveVariant = async (v: ProjectVariant) => {
    try {
      setSavingVariantId(v.variant_id);
      await api.projects.adminUpdateVariant(v.variant_id, {
        label: v.label,
        price: v.price,
        stock_quantity: v.stock_quantity,
        is_active: v.is_active,
      });
      if (variantModalProject) {
        const res = await api.projects.adminGetVariants(variantModalProject.slug);
        setVariants(res.variants || []);
      }
    } catch (err: any) {
      alert(err.message || 'Failed to save variant');
    } finally {
      setSavingVariantId(null);
    }
  };

  const handleUploadVariantFile = async (v: ProjectVariant, file: File) => {
    try {
      setSavingVariantId(v.variant_id);
      const fd = new FormData();
      fd.append('file', file);
      fd.append('title', `${v.project_title} - ${file.name}`);
      fd.append('resource_key', v.resources?.[0]?.resource_key || 'primary');
      await api.projects.adminUploadVariantResource(v.variant_id, fd);
      if (variantModalProject) {
        const res = await api.projects.adminGetVariants(variantModalProject.slug);
        setVariants(res.variants || []);
      }
    } catch (err: any) {
      alert(err.message || 'Failed to upload resource file');
    } finally {
      setSavingVariantId(null);
    }
  };

  useEffect(() => {
    loadProjects();
  }, []);

  const loadProjects = async () => {
    try {
      setLoading(true);
      const res = await api.projects.getAdminAll();
      setProjects(res.projects || []);
    } catch (err) {
      console.error('Failed to load admin projects:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!window.confirm('Are you sure you want to delete this DIY project?')) return;
    try {
      await api.projects.delete(id);
      setProjects(projects.filter(p => p.id !== id));
    } catch (err: any) {
      alert(err.message || 'Failed to delete project');
    }
  };

  const handleOpenModal = (proj: any = null) => {
    setEditingProject(proj ? { ...proj } : {
      title: '',
      slug: '',
      category: 'IoT & Smart Agriculture',
      difficulty: 'Beginner',
      estimated_time: '2-3 Hours',
      image_url: 'https://images.unsplash.com/photo-1558346490-a72e53ae2d4f?auto=format&fit=crop&w=800&q=80',
      short_description: '',
      description: '',
      circuit_diagram_url: '',
      code_url: '',
      youtube_url: '',
      is_featured: 0,
      is_active: 1
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingProject.id) {
        await api.projects.update(editingProject.id, editingProject);
      } else {
        await api.projects.create(editingProject);
      }
      setModalOpen(false);
      loadProjects();
    } catch (err: any) {
      alert(err.message || 'Failed to save project');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-gray-200">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-gray-900 flex items-center space-x-2">
            <Wrench className="text-amber-500" size={24} />
            <span>DIY Electronics Projects Manager</span>
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            Manage public engineering project tutorials, circuit schematics, and component hardware BOMs.
          </p>
        </div>

        <button
          onClick={() => handleOpenModal()}
          className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-gray-950 font-bold rounded-lg text-xs flex items-center space-x-1.5 transition shadow"
        >
          <Plus size={15} />
          <span>Add New DIY Project</span>
        </button>
      </div>

      {loading ? (
        <div className="p-12 text-center text-xs text-gray-500">Loading projects...</div>
      ) : (
        <div className="bg-white rounded-xl shadow-xs border border-gray-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="bg-gray-50 text-gray-600 font-bold border-b border-gray-200">
                  <th className="py-2.5 px-3">Project</th>
                  <th className="py-2.5 px-3">Category</th>
                  <th className="py-2.5 px-3">Difficulty</th>
                  <th className="py-2.5 px-3">Est. Time</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-gray-700">
                {projects.map((proj) => (
                  <tr key={proj.id} className="hover:bg-gray-50/80">
                    <td className="py-2.5 px-3">
                      <div className="flex items-center space-x-3">
                        <img src={proj.image_url} alt={proj.title} className="w-10 h-10 object-cover rounded bg-gray-100" />
                        <div>
                          <div className="font-bold text-gray-900">{proj.title}</div>
                          <div className="text-[10px] text-gray-400 font-mono">/{proj.slug}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-gray-600">{proj.category}</td>
                    <td className="py-2.5 px-3">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        proj.difficulty === 'Beginner' ? 'bg-emerald-100 text-emerald-800' :
                        proj.difficulty === 'Intermediate' ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-800'
                      }`}>
                        {proj.difficulty}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-gray-600">{proj.estimated_time}</td>
                    <td className="py-2.5 px-3 text-center">
                      <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                        proj.is_active ? 'bg-emerald-100 text-emerald-800' : 'bg-gray-100 text-gray-500'
                      }`}>
                        {proj.is_active ? 'Active' : 'Draft'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right space-x-2">
                      <button
                        onClick={() => openVariantModal(proj)}
                        className="px-2 py-1 text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded font-semibold inline-flex items-center gap-1"
                        title="Manage Variants & Digital Files"
                      >
                        <Layers size={13} />
                        <span>Variants</span>
                      </button>
                      <button
                        onClick={() => handleOpenModal(proj)}
                        className="p-1.5 text-blue-600 hover:bg-blue-50 rounded"
                        title="Edit"
                      >
                        <Edit size={14} />
                      </button>
                      <button
                        onClick={() => handleDelete(proj.id)}
                        className="p-1.5 text-red-600 hover:bg-red-50 rounded"
                        title="Delete"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Edit / Create Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-xl w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="font-extrabold text-base text-gray-900 border-b border-gray-100 pb-3">
              {editingProject?.id ? 'Edit DIY Project' : 'Add New DIY Project'}
            </h3>

            <form onSubmit={handleSave} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-gray-700 mb-1">Project Title</label>
                <input
                  type="text"
                  required
                  value={editingProject.title}
                  onChange={(e) => setEditingProject({ ...editingProject, title: e.target.value })}
                  className="w-full px-3 py-1.5 border border-gray-300 rounded text-xs focus:ring-1 focus:ring-amber-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Category</label>
                  <input
                    type="text"
                    required
                    value={editingProject.category}
                    onChange={(e) => setEditingProject({ ...editingProject, category: e.target.value })}
                    className="w-full px-3 py-1.5 border border-gray-300 rounded text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Difficulty</label>
                  <select
                    value={editingProject.difficulty}
                    onChange={(e) => setEditingProject({ ...editingProject, difficulty: e.target.value })}
                    className="w-full px-3 py-1.5 border border-gray-300 rounded text-xs"
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Estimated Time</label>
                  <input
                    type="text"
                    value={editingProject.estimated_time}
                    onChange={(e) => setEditingProject({ ...editingProject, estimated_time: e.target.value })}
                    className="w-full px-3 py-1.5 border border-gray-300 rounded text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Image URL</label>
                  <input
                    type="text"
                    required
                    value={editingProject.image_url}
                    onChange={(e) => setEditingProject({ ...editingProject, image_url: e.target.value })}
                    className="w-full px-3 py-1.5 border border-gray-300 rounded text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Short Description</label>
                <textarea
                  rows={2}
                  value={editingProject.short_description || ''}
                  onChange={(e) => setEditingProject({ ...editingProject, short_description: e.target.value })}
                  className="w-full px-3 py-1.5 border border-gray-300 rounded text-xs"
                />
              </div>

              <div>
                <label className="block font-bold text-gray-700 mb-1">Full Description</label>
                <textarea
                  rows={4}
                  required
                  value={editingProject.description || ''}
                  onChange={(e) => setEditingProject({ ...editingProject, description: e.target.value })}
                  className="w-full px-3 py-1.5 border border-gray-300 rounded text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-gray-700 mb-1">Code URL (GitHub)</label>
                  <input
                    type="text"
                    value={editingProject.code_url || ''}
                    onChange={(e) => setEditingProject({ ...editingProject, code_url: e.target.value })}
                    className="w-full px-3 py-1.5 border border-gray-300 rounded text-xs"
                  />
                </div>
                <div>
                  <label className="block font-bold text-gray-700 mb-1">YouTube URL</label>
                  <input
                    type="text"
                    value={editingProject.youtube_url || ''}
                    onChange={(e) => setEditingProject({ ...editingProject, youtube_url: e.target.value })}
                    className="w-full px-3 py-1.5 border border-gray-300 rounded text-xs"
                  />
                </div>
              </div>

              <div className="flex justify-end space-x-2 pt-4 border-t border-gray-100">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-800 font-bold rounded text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-gray-950 font-bold rounded text-xs"
                >
                  Save Project
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Variants & Digital Resource Upload Modal */}
      {variantModalProject && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-3xl w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto text-left">
            <div className="flex items-center justify-between border-b border-gray-100 pb-3">
              <div>
                <h3 className="font-extrabold text-base text-gray-900">
                  Purchase Variants & Digital Files — {variantModalProject.title}
                </h3>
                <p className="text-[11px] text-gray-500">
                  Set pricing & stock for physical options and upload PDF/PPTX/ZIP/INO/SVG deliverables for digital bundles.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setVariantModalProject(null)}
                className="px-3 py-1 bg-gray-100 hover:bg-gray-200 rounded text-xs font-bold"
              >
                Close
              </button>
            </div>

            {variantsLoading ? (
              <div className="p-8 text-center text-xs text-gray-500">Loading purchase variants...</div>
            ) : (
              <div className="space-y-3 text-xs">
                {variants.map((v, idx) => (
                  <div key={v.variant_id} className="border border-gray-200 rounded-lg p-3.5 bg-gray-50/70 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-gray-900">{v.label}</span>
                        <span className={`ml-2 text-[10px] font-bold px-2 py-0.5 rounded uppercase ${
                          v.fulfillment_type === 'digital' ? 'bg-indigo-100 text-indigo-800' : 'bg-emerald-100 text-emerald-800'
                        }`}>
                          {v.fulfillment_type}
                        </span>
                        <span className="ml-2 text-[10px] font-mono text-gray-400">{v.sku}</span>
                      </div>
                      <label className="flex items-center gap-1.5 font-semibold text-gray-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={v.is_active}
                          onChange={(e) => {
                            const copy = [...variants];
                            copy[idx] = { ...v, is_active: e.target.checked };
                            setVariants(copy);
                          }}
                        />
                        <span>Active</span>
                      </label>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
                      <div>
                        <label className="block font-semibold text-gray-600 mb-1">Price (₹)</label>
                        <input
                          type="number"
                          min="0"
                          value={v.price}
                          onChange={(e) => {
                            const copy = [...variants];
                            copy[idx] = { ...v, price: Number(e.target.value) };
                            setVariants(copy);
                          }}
                          className="w-full px-2.5 py-1.5 border border-gray-300 rounded bg-white font-bold"
                        />
                      </div>
                      <div>
                        <label className="block font-semibold text-gray-600 mb-1">
                          {v.fulfillment_type === 'digital' ? 'Stock (Digital Unlimited)' : 'Physical Stock Qty'}
                        </label>
                        <input
                          type="number"
                          min="0"
                          disabled={v.fulfillment_type === 'digital'}
                          value={v.stock_quantity}
                          onChange={(e) => {
                            const copy = [...variants];
                            copy[idx] = { ...v, stock_quantity: Number(e.target.value) };
                            setVariants(copy);
                          }}
                          className="w-full px-2.5 py-1.5 border border-gray-300 rounded bg-white disabled:bg-gray-100"
                        />
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleSaveVariant(v)}
                          disabled={savingVariantId === v.variant_id}
                          className="flex-1 bg-amber-400 hover:bg-amber-500 text-slate-950 font-bold px-3 py-1.5 rounded flex items-center justify-center gap-1"
                        >
                          <Check size={13} />
                          <span>{savingVariantId === v.variant_id ? 'Saving...' : 'Save'}</span>
                        </button>
                        {v.fulfillment_type === 'digital' && (
                          <label className="cursor-pointer bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-3 py-1.5 rounded flex items-center gap-1">
                            <Upload size={13} />
                            <span>Upload File</span>
                            <input
                              type="file"
                              accept=".pdf,.pptx,.ppt,.zip,.ino,.c,.cpp,.py,.txt,.svg,.png"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) handleUploadVariantFile(v, f);
                              }}
                            />
                          </label>
                        )}
                      </div>
                    </div>

                    {v.fulfillment_type === 'digital' && v.resources?.length > 0 && (
                      <div className="text-[11px] text-gray-600 bg-white border border-gray-200 rounded p-2">
                        Attached resources: {v.resources.map((r) => `${r.file_name} (${r.format})`).join(', ')}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
