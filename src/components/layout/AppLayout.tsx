"use client";
import { isSuperadminEmail } from '@/lib/auth/superadmin';
import React, { useState } from 'react';
import { 
  DndContext, DragEndEvent, DragStartEvent, TouchSensor, MouseSensor, useSensor, useSensors, DragOverlay
} from '@dnd-kit/core';
import { TeamMember, Phase, Allocation, ProjectCost, Project } from '@/lib/firebase/schema';
import { addAllocation, addProjectCost, updateAllocation, deleteAllocation, deleteProjectCost, updateProjectCost, updateProject, refreshProjectAllocationRates } from '@/lib/firebase/db';
import { computeProjectFinancials } from '@/lib/utils/projectFinancials';
import { ProjectFinancialHeader } from '@/components/layout/ProjectFinancialHeader';
import { useUndo } from '@/lib/context/UndoContext';
import { DraggablePersonChip } from '../dnd/DraggablePersonChip';
import { DraggableCostChip } from '../dnd/DraggableCostChip';
import { DraggablePhaseAllocationChip, ExtendedAllocation } from '../dnd/DraggablePhaseAllocationChip';
import { DraggablePhaseCostChip } from '../dnd/DraggablePhaseCostChip';
import { DroppablePhaseLane } from '../dnd/DroppablePhaseLane';
import { AllocationModal } from '../modals/AllocationModal';
import { CostModal } from '../modals/CostModal';
import { ConfirmModal } from '../modals/ConfirmModal';
import { ProjectSettingsModal } from '../modals/ProjectSettingsModal';
import { PanelLeftClose, PanelLeftOpen, Users, ChevronDown, ChevronRight, PlusCircle, Menu, Edit3, Check, CalendarDays, RefreshCw } from 'lucide-react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { getCategories } from '@/lib/firebase/db';
import { useAppSettings, useAuth } from '@/lib/auth/AuthContext';
import { viewMath } from '@/lib/currency/view';
import { TeamCategory } from '@/lib/firebase/schema';
import { Tooltip } from '@/components/ui/Tooltip';
import { tc } from '@/lib/theme';
interface AppLayoutProps {
  project?: Project | null;
  members: TeamMember[];
  phases: Phase[];
  allocations: Allocation[];
  projectCosts?: ProjectCost[];
  onAllocationAdded: () => void;
}

export function AppLayout({ project, members, phases, allocations, projectCosts = [], onAllocationAdded }: AppLayoutProps) {
  const { pushAction } = useUndo();
  const { formatCurrency, areaUnit, currencyView } = useAppSettings();
  const { user, dbUser } = useAuth();
  const isAdmin = dbUser?.role === 'admin' || isSuperadminEmail(user?.email);

  const [isProjectSettingsOpen, setIsProjectSettingsOpen] = useState(false);
  const [isRefreshingRates, setIsRefreshingRates] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [activeMember, setActiveMember] = useState<TeamMember | null>(null);
  
  // Sidebar accordion states (all expanded by default)
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});
  const [isTeamMenuOpen, setIsTeamMenuOpen] = useState(false);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [pendingAllocation, setPendingAllocation] = useState<{ member: TeamMember, phase: Phase, existing?: Allocation } | null>(null);
  const [allocationToDelete, setAllocationToDelete] = useState<string | null>(null);
  
  // Cost Modal State
  const [isCostModalOpen, setIsCostModalOpen] = useState(false);
  const [pendingCost, setPendingCost] = useState<{ type: 'rendering' | 'trip' | 'consultant' | 'other', phase: Phase } | null>(null);
  const [activeCostTemplate, setActiveCostTemplate] = useState<'rendering' | 'trip' | 'consultant' | null>(null);
  const [activeExistingAllocation, setActiveExistingAllocation] = useState<ExtendedAllocation | null>(null);
  const [activeExistingCost, setActiveExistingCost] = useState<ProjectCost | null>(null);
  const [isAltPressed, setIsAltPressed] = useState(false);

  const [categories, setCategories] = useState<TeamCategory[]>([]);
  
  // Local state for optimistic UI updates during drag-and-drop
  const [localAllocations, setLocalAllocations] = useState<Allocation[]>(allocations);
  const [localProjectCosts, setLocalProjectCosts] = useState<ProjectCost[]>(projectCosts);

  React.useEffect(() => {
    setLocalAllocations(allocations);
  }, [allocations]);

  React.useEffect(() => {
    setLocalProjectCosts(projectCosts);
  }, [projectCosts]);

  React.useEffect(() => {
    getCategories().then(data => {
      setCategories(data);
    });

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Alt') setIsAltPressed(true);
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Alt') setIsAltPressed(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // Group members by category
  const membersByCategory = React.useMemo(() => {
    const groups: Record<string, TeamMember[]> = {};
    members.forEach(m => {
      const cat = m.category || 'UNCATEGORIZED';
      if (!groups[cat]) groups[cat] = [];
      groups[cat].push(m);
    });
    return groups;
  }, [members]);

  const toggleCategory = (cat: string) => {
    setExpandedCategories(prev => ({
      ...prev,
      [cat]: prev[cat] === undefined ? true : !prev[cat] // If undefined, it means it's collapsed by default, so set to true
    }));
  };

  const handleCollapseAll = () => {
    const newState: Record<string, boolean> = {};
    Object.keys(membersByCategory).forEach(cat => newState[cat] = false);
    setExpandedCategories(newState);
    setIsTeamMenuOpen(false);
  };

  const handleExpandAll = () => {
    const newState: Record<string, boolean> = {};
    Object.keys(membersByCategory).forEach(cat => newState[cat] = true);
    setExpandedCategories(newState);
    setIsTeamMenuOpen(false);
  };

  const isExpanded = (cat: string) => expandedCategories[cat] === true; // false by default

  const mouseSensor = useSensor(MouseSensor, { activationConstraint: { distance: 5 } });
  const touchSensor = useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } });
  const sensors = useSensors(mouseSensor, touchSensor);

  const handleDragStart = (event: DragStartEvent) => {
    const { active } = event;
    if (active.data.current?.type === 'Person') {
      const member = members.find(m => `person-${m.id}` === active.id);
      if (member) setActiveMember(member);
    } else if (active.data.current?.type === 'CostTemplate') {
      setActiveCostTemplate(active.data.current.costType);
    } else if (active.data.current?.type === 'ExistingAllocation') {
      setActiveExistingAllocation(active.data.current.allocation);
    } else if (active.data.current?.type === 'ExistingCost') {
      setActiveExistingCost(active.data.current.cost);
    }
  };

  const handleDragEnd = async (event: DragEndEvent) => {
    setActiveMember(null);
    setActiveCostTemplate(null);
    setActiveExistingAllocation(null);
    setActiveExistingCost(null);
    
    const { active, over } = event;
    
    // Deletion handling (dropped outside any droppable)
    if (!over) {
      if (active.data.current?.type === 'ExistingAllocation') {
        const { allocation } = active.data.current;
        setLocalAllocations(prev => prev.filter(a => a.id !== allocation.id));
        await deleteAllocation(allocation.id);
        pushAction({
          name: 'Remove Allocation',
          undo: async () => {
            const { id, ...rest } = allocation;
            await addAllocation(rest);
            onAllocationAdded();
          }
        });
        onAllocationAdded();
      } else if (active.data.current?.type === 'ExistingCost') {
        const { cost } = active.data.current;
        setLocalProjectCosts(prev => prev.filter(c => c.id !== cost.id));
        await deleteProjectCost(cost.id);
        pushAction({
          name: 'Remove Cost',
          undo: async () => {
            const { id, ...rest } = cost;
            await addProjectCost(rest);
            onAllocationAdded();
          }
        });
        onAllocationAdded();
      }
      return;
    }

    if (over && over.data.current?.type === 'Phase') {
      const phase = over.data.current.phase as Phase;
      
      if (active.data.current?.type === 'Person') {
        const member = active.data.current.member as TeamMember;
        setPendingAllocation({ member, phase });
        setIsModalOpen(true);
      } else if (active.data.current?.type === 'CostTemplate') {
        const type = active.data.current.costType as 'rendering' | 'trip' | 'consultant' | 'other';
        setPendingCost({ type, phase });
        setIsCostModalOpen(true);
      } else if (active.data.current?.type === 'ExistingAllocation') {
        const { allocation, sourcePhaseId } = active.data.current;
        if (sourcePhaseId !== phase.id) {
          if (isAltPressed) {
            // Duplicate
            const { id, member, ...allocData } = allocation;
            const newId = await addAllocation({ ...allocData, phaseId: phase.id! });
            pushAction({
              name: 'Duplicate Allocation',
              undo: async () => {
                await deleteAllocation(newId);
                onAllocationAdded();
              }
            });
          } else {
            // Move
            const id = allocation.id;
            setLocalAllocations(prev => prev.map(a => a.id === id ? { ...a, phaseId: phase.id as string } : a));
            await updateAllocation(id, { phaseId: phase.id as string });
            pushAction({
              name: 'Move Allocation',
              undo: async () => {
                await updateAllocation(id, { phaseId: sourcePhaseId });
                onAllocationAdded();
              }
            });
          }
          onAllocationAdded();
        }
      } else if (active.data.current?.type === 'ExistingCost') {
        const { cost, sourcePhaseId } = active.data.current;
        if (sourcePhaseId !== phase.id) {
          if (isAltPressed) {
            // Duplicate
            const { id, ...costData } = cost;
            const newId = await addProjectCost({ ...costData, phaseId: phase.id! });
            pushAction({
              name: 'Duplicate Cost',
              undo: async () => {
                await deleteProjectCost(newId);
                onAllocationAdded();
              }
            });
          } else {
            // Move
            const id = cost.id;
            setLocalProjectCosts(prev => prev.map(c => c.id === id ? { ...c, phaseId: phase.id as string } : c));
            await updateProjectCost(id, { phaseId: phase.id as string });
            pushAction({
              name: 'Move Cost',
              undo: async () => {
                await updateProjectCost(id, { phaseId: sourcePhaseId });
                onAllocationAdded();
              }
            });
          }
          onAllocationAdded();
        }
      }
    }
  };

  const handleSaveAllocation = async (allocationData: Omit<Allocation, 'id' | 'phaseId' | 'memberId' | 'companyId' | 'projectId'>) => {
    if (pendingAllocation && pendingAllocation.phase.id && pendingAllocation.member.id) {
      if (pendingAllocation.existing && pendingAllocation.existing.id) {
        const oldData = { ...pendingAllocation.existing };
        const id = pendingAllocation.existing.id;
        await updateAllocation(id, allocationData);
        pushAction({
          name: 'Edit Allocation',
          undo: async () => {
            await updateAllocation(id, {
              allocationType: oldData.allocationType,
              allocationValue: oldData.allocationValue,
              hours: oldData.hours
            });
            onAllocationAdded();
          }
        });
      } else {
        const newId = await addAllocation({
          projectId: pendingAllocation.phase.projectId,
          phaseId: pendingAllocation.phase.id,
          memberId: pendingAllocation.member.id,
          ...allocationData
        });
        pushAction({
          name: 'Add Allocation',
          undo: async () => {
            await deleteAllocation(newId);
            onAllocationAdded();
          }
        });
      }
      onAllocationAdded();
    }
  };

  const handleEditAllocation = (alloc: Allocation, member: TeamMember, phase: Phase) => {
    setPendingAllocation({ member, phase, existing: alloc });
    setIsModalOpen(true);
  };

  const handleRefreshRates = async () => {
    if (!project?.id || isRefreshingRates) return;
    setIsRefreshingRates(true);
    try {
      const updated = await refreshProjectAllocationRates(project.id);
      onAllocationAdded();
      window.dispatchEvent(new CustomEvent('show-toast', {
        detail: { message: updated > 0 ? `Refreshed ${updated} rate${updated === 1 ? '' : 's'} to current team costs.` : 'All rates already match current team costs.' }
      }));
    } catch (e) {
      console.error(e);
      window.dispatchEvent(new CustomEvent('show-toast', { detail: { message: 'Failed to refresh rates.' } }));
    } finally {
      setIsRefreshingRates(false);
    }
  };

  const handleDeleteAllocation = async (id: string) => {
    setAllocationToDelete(id);
  };

  const confirmDeleteAllocation = async () => {
    if (allocationToDelete) {
      const allocObj = allocations.find(a => a.id === allocationToDelete);
      await deleteAllocation(allocationToDelete);
      if (allocObj) {
        pushAction({
          name: 'Remove Allocation',
          undo: async () => {
            const { id, ...rest } = allocObj;
            await addAllocation(rest);
            onAllocationAdded();
          }
        });
      }
      setAllocationToDelete(null);
      onAllocationAdded();
    }
  };

  const handleSaveCost = async (costData: Omit<ProjectCost, 'id' | 'phaseId' | 'projectId' | 'companyId'>) => {
    if (pendingCost && pendingCost.phase.id && pendingCost.phase.projectId) {
      const newId = await addProjectCost({
        projectId: pendingCost.phase.projectId,
        phaseId: pendingCost.phase.id,
        ...costData
      });
      pushAction({
        name: 'Add Cost',
        undo: async () => {
          await deleteProjectCost(newId);
          onAllocationAdded();
        }
      });
      onAllocationAdded(); // trigger data reload
    }
  };

  const handleDuplicateAllocation = async (allocation: Allocation, currentIndex: number) => {
    if (currentIndex + 1 < phases.length) {
      const nextPhase = phases[currentIndex + 1];
      const { id, ...allocData } = allocation;
      const newId = await addAllocation({ ...allocData, phaseId: nextPhase.id! });
      pushAction({
        name: 'Duplicate Allocation',
        undo: async () => {
          await deleteAllocation(newId);
          onAllocationAdded();
        }
      });
      onAllocationAdded();
    }
  };

  const handleDuplicateCost = async (cost: ProjectCost, currentIndex: number) => {
    if (currentIndex + 1 < phases.length) {
      const nextPhase = phases[currentIndex + 1];
      const { id, ...costData } = cost;
      const newId = await addProjectCost({ ...costData, phaseId: nextPhase.id! });
      pushAction({
        name: 'Duplicate Cost',
        undo: async () => {
          await deleteProjectCost(newId);
          onAllocationAdded();
        }
      });
      onAllocationAdded();
    }
  };

  const handleDuplicateAllAllocation = async (allocation: Allocation, currentIndex: number) => {
    const { id, ...allocData } = allocation;
    const promises = phases.map((phase, idx) => {
      if (idx !== currentIndex) {
        return addAllocation({ ...allocData, phaseId: phase.id! });
      }
      return Promise.resolve(null);
    });
    const newIds = (await Promise.all(promises)).filter(Boolean) as string[];
    pushAction({
      name: 'Duplicate Allocation to All',
      undo: async () => {
        await Promise.all(newIds.map(newId => deleteAllocation(newId)));
        onAllocationAdded();
      }
    });
    onAllocationAdded();
  };

  const handleDuplicateAllCost = async (cost: ProjectCost, currentIndex: number) => {
    const { id, ...costData } = cost;
    const promises = phases.map((phase, idx) => {
      if (idx !== currentIndex) {
        return addProjectCost({ ...costData, phaseId: phase.id! });
      }
      return Promise.resolve(null);
    });
    const newIds = (await Promise.all(promises)).filter(Boolean) as string[];
    pushAction({
      name: 'Duplicate Cost to All',
      undo: async () => {
        await Promise.all(newIds.map(newId => deleteProjectCost(newId)));
        onAllocationAdded();
      }
    });
    onAllocationAdded();
  };

  return (
    <DndContext sensors={sensors} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
      <div className="flex h-full font-sans">
        {/* Sidebar */}
        <div 
          id="tour-team-sidebar"
          className={cn(
            "bg-white dark:bg-ink-900 border-r border-ink-200 dark:border-ink-800 flex flex-col transition-all duration-300 ease-in-out relative shadow-[4px_0_24px_rgba(0,0,0,0.02)] z-20 shrink-0 h-full",
            isSidebarOpen ? "w-80" : "w-0 overflow-hidden opacity-0"
          )}
        >
          <div className="p-4 border-b border-ink-100 dark:border-ink-800 flex items-center justify-between bg-ink-50 dark:bg-ink-900 shrink-0 transition-colors">
            <div className="flex items-center gap-2 text-ink-700 dark:text-ink-300">
              <PlusCircle size={16} />
              <h2 className="font-semibold text-sm">Additional costs</h2>
            </div>
          </div>
          <div className="p-4 flex flex-col gap-2 bg-white dark:bg-ink-900 border-b border-ink-200 dark:border-ink-800 transition-colors">
            <DraggableCostChip type="rendering" />
            <DraggableCostChip type="trip" />
            <DraggableCostChip type="consultant" />
            <DraggableCostChip type="other" />
          </div>

          <div className="p-4 border-b border-ink-100 dark:border-ink-800 flex items-center justify-between bg-ink-50 dark:bg-ink-900 shrink-0 transition-colors">
            <div className="flex items-center gap-2 text-ink-700 dark:text-ink-300">
              <Users size={16} />
              <h2 className="font-semibold text-sm">Team resources</h2>
            </div>
            
            <div className="relative">
              <Tooltip content="Menu" position="left">
                <button 
                  onClick={() => setIsTeamMenuOpen(!isTeamMenuOpen)}
                  className="p-1.5 text-ink-500 hover:text-ink-600 dark:hover:text-ink-200 hover:bg-ink-200 dark:hover:bg-ink-800 rounded-md transition-colors"
                >
                  <Menu size={16} />
                </button>
              </Tooltip>
              
              {isTeamMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setIsTeamMenuOpen(false)} />
                  <div className="absolute right-0 top-full mt-1 w-36 bg-white dark:bg-ink-800 rounded-xl shadow-lg border border-ink-200 dark:border-ink-700 py-1 z-50 overflow-hidden">
                    <button onClick={handleExpandAll} className="w-full text-left px-4 py-2 text-sm font-medium text-ink-700 dark:text-ink-300 hover:bg-ink-50 dark:hover:bg-ink-700 transition-colors">Open all</button>
                    <button onClick={handleCollapseAll} className="w-full text-left px-4 py-2 text-sm font-medium text-ink-700 dark:text-ink-300 hover:bg-ink-50 dark:hover:bg-ink-700 transition-colors">Collapse all</button>
                  </div>
                </>
              )}
            </div>
          </div>
          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4 bg-white dark:bg-ink-900 transition-colors">
            {members.length === 0 && <div className="text-center text-sm text-ink-500 dark:text-ink-400 p-4 font-medium border-2 border-dashed border-ink-200 dark:border-ink-700 rounded-xl">No team members available. Go to Team Resources to add some.</div>}
            
            {Object.entries(membersByCategory)
              .sort(([catA], [catB]) => {
                const orderA = categories.find(c => c.id === catA)?.order ?? 99;
                const orderB = categories.find(c => c.id === catB)?.order ?? 99;
                return orderA - orderB;
              })
              .map(([category, catMembers]) => {
                const displayCat = categories.find(c => c.id === category)?.name || 'Uncategorized';
                const displayColor = categories.find(c => c.id === category)?.color || tc('ink', 400);
                return (
              <div key={category} className="flex flex-col gap-1.5">
                <button 
                  onClick={() => toggleCategory(category)}
                  className="flex items-center justify-between w-full text-xs font-medium text-ink-500 dark:text-ink-400 py-1 hover:text-ink-700 dark:hover:text-ink-200 transition-colors"
                >
                  <div className="flex items-center gap-1.5">
                    {isExpanded(category) ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                    {displayCat} ({catMembers.length})
                  </div>
                  <div className="w-2.5 h-2.5 rounded-full shrink-0 mr-1" style={{ backgroundColor: displayColor }} />
                </button>
                
                {isExpanded(category) && (
                  <div className="flex flex-col gap-1.5 pl-1">
                    {catMembers.map(member => (
                      <DraggablePersonChip key={member.id} member={member} />
                    ))}
                  </div>
                )}
              </div>
              );
            })}
          </div>
        </div>

        {/* Main Content */}
        <div className="flex-1 flex flex-col h-full relative">
          {!isSidebarOpen && (
            <button 
              onClick={() => setIsSidebarOpen(true)}
              className="absolute top-4 left-4 z-30 p-2.5 bg-white dark:bg-ink-800 rounded-xl shadow-md border border-ink-200 dark:border-ink-700 text-ink-500 dark:text-ink-300 hover:text-ink-800 dark:hover:text-ink-50 transition-all hover:scale-105 active:scale-95"
            >
              <PanelLeftOpen size={20} />
            </button>
          )}

          {/* Canvas */}
          <main className="flex-1 relative bg-ink-50 dark:bg-black">
            <div className="absolute inset-0 bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] bg-fixed opacity-95 dark:opacity-20 pointer-events-none transition-opacity" />
            
            <div className="absolute inset-0 overflow-x-hidden overflow-y-auto p-8 z-10">
              {project && (() => {
                const projectPhases = phases.filter(p => p.projectId === project.id);
                const { totalCost, profitMarginPercent, totalFee, isFixedFee } = computeProjectFinancials(project, projectPhases, localAllocations, localProjectCosts, members);

                return (
                  <div id="tour-title-block" className="mb-6">
                    <ProjectFinancialHeader
                      totalCost={totalCost}
                      profitMarginPercent={profitMarginPercent}
                      totalFee={totalFee}
                      formatCurrency={formatCurrency}
                      marginEditable
                      onMarginChange={async (val) => {
                        await updateProject(project.id!, { profitMargin: val });
                        onAllocationAdded();
                      }}
                      isFixedFee={isFixedFee}
                      onFixedFeeChange={async (fee) => {
                        // Typed in the currency shown; stored in the company currency, plus its contract value
                        const { fromView, contractOf } = viewMath(currencyView);
                        await updateProject(project.id!, fee === null
                          ? ({ fixedFee: null, fixedFeeContract: null } as unknown as Partial<Project>)
                          : { fixedFee: Math.round(fromView(fee) * 100) / 100, ...(currencyView ? { fixedFeeContract: Math.round(contractOf(fee)! * 100) / 100 } : {}) });
                        onAllocationAdded();
                      }}
                      showRefreshRates={isAdmin}
                      isRefreshingRates={isRefreshingRates}
                      onRefreshRates={handleRefreshRates}
                      left={
                        <div className="flex items-center gap-4 flex-wrap">
                          <div className="flex items-baseline gap-2 min-w-0">
                            <h2 className="font-bold text-lg text-ink-800 dark:text-ink-100 line-clamp-2 min-w-0" title={project.name}>
                              <Link
                                href={`/projects?project=${project.id}`}
                                title="Open in Projects & phases"
                                className="hover:text-accent-600 dark:hover:text-accent-400 hover:underline underline-offset-4 decoration-2 decoration-accent-500/40 transition-colors"
                              >
                                {project.name}
                              </Link>
                            </h2>
                            <button
                              onClick={() => setIsProjectSettingsOpen(true)}
                              className="text-ink-500 hover:text-accent-500 p-1 hover:bg-accent-50 dark:hover:bg-accent-900/30 rounded-full transition-colors"
                              title="Project settings: fee type, contract currency, proposal details"
                            >
                              <Edit3 size={14} />
                            </button>
                            <Link href={`/planning?project=${project.id}`}>
                              <button
                                className="text-ink-500 hover:text-positive-500 p-1 hover:bg-positive-50 dark:hover:bg-positive-900/30 rounded-full transition-colors"
                                title="Open in Planner"
                              >
                                <CalendarDays size={14} />
                              </button>
                            </Link>
                            {project.area && (
                              <span className="text-sm font-medium text-ink-500 dark:text-ink-400 ml-2">
                                {project.area} {areaUnit}
                              </span>
                            )}
                          </div>
                          <div className="relative">
                            <select
                              value={project.status || 'Draft'}
                              onChange={async (e) => {
                                await updateProject(project.id!, { status: e.target.value });
                                onAllocationAdded();
                              }}
                              className="px-3 py-1.5 text-xs font-medium rounded-md bg-ink-100 text-ink-600 dark:bg-ink-800 dark:text-ink-300 border-none outline-none focus:ring-2 focus:ring-accent-500/50 cursor-pointer appearance-none text-center pr-8"
                            >
                              <option value="Draft">Draft</option>
                              <option value="Proposed">Proposed</option>
                              <option value="Active">Active</option>
                              <option value="Completed">Completed</option>
                              <option value="Lost">Lost/archived</option>
                            </select>
                            <ChevronDown size={12} className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-500 pointer-events-none" />
                          </div>
                        </div>
                      }
                    />
                  </div>
                );
              })()}
              <div className="grid grid-cols-[repeat(auto-fill,minmax(320px,1fr))] gap-6 items-start pb-12">
                {phases.length === 0 ? (
                  <div className="text-ink-500 dark:text-ink-400 flex items-center justify-center w-full h-full font-medium">This project has no phases yet. Add some in the Projects tab.</div>
                ) : (
                  phases.map((phase, index) => {
                    const phaseAllocations = localAllocations
                      .filter(a => a.phaseId === phase.id)
                      .map(a => {
                        // Someone who has left the team: keep the chip (and its cost, at the saved
                        // rate) so the proposal stays as issued, flagged so the role can be refilled.
                        const member = members.find(m => m.id === a.memberId);
                        return {
                          ...a,
                          memberMissing: !member,
                          member: member ?? {
                            id: a.memberId,
                            companyId: '',
                            name: 'Former team member',
                            position: '',
                            type: 'Employee',
                            salary: 0,
                            overheads: 0,
                            costPerHour: a.costPerHourSnapshot ?? 0,
                            currency: '',
                          },
                        };
                      });
                      
                    const phaseCosts = localProjectCosts.filter(c => c.phaseId === phase.id);
                      
                    return (
                      <DroppablePhaseLane 
                        key={phase.id}
                        phase={phase} 
                        allocations={phaseAllocations}
                        projectCosts={phaseCosts}
                        onUpdated={onAllocationAdded}
                        onEditAllocation={(alloc, member) => handleEditAllocation(alloc, member, phase)}
                        onDeleteAllocation={setAllocationToDelete}
                        hasNextPhase={index < phases.length - 1}
                        onDuplicateAllocation={(alloc) => handleDuplicateAllocation(alloc, index)}
                        onDuplicateCost={(cost) => handleDuplicateCost(cost, index)}
                        onDuplicateAllAllocation={phases.length > 1 ? (alloc) => handleDuplicateAllAllocation(alloc, index) : undefined}
                        onDuplicateAllCost={phases.length > 1 ? (cost) => handleDuplicateAllCost(cost, index) : undefined}
                        categories={categories}
                      />
                    );
                  })
                )}
              </div>
            </div>
          </main>
        </div>
        
        {/* Modals and Overlays */}
        <DragOverlay dropAnimation={{ duration: 250, easing: 'cubic-bezier(0.18, 0.67, 0.6, 1.22)' }}>
          {activeMember ? (
            <div className="opacity-95 scale-105 rotate-3 shadow-2xl cursor-grabbing">
              <DraggablePersonChip member={activeMember} />
            </div>
          ) : activeCostTemplate ? (
            <div className="opacity-95 scale-105 rotate-3 shadow-2xl cursor-grabbing">
              <DraggableCostChip type={activeCostTemplate} />
            </div>
          ) : activeExistingAllocation ? (
            <div className="opacity-95 scale-105 shadow-2xl cursor-grabbing w-[300px]">
              <DraggablePhaseAllocationChip 
                allocation={activeExistingAllocation} 
                hasNextPhase={false} 
              />
            </div>
          ) : activeExistingCost ? (
            <div className="opacity-95 scale-105 shadow-2xl cursor-grabbing w-[300px]">
              <DraggablePhaseCostChip 
                cost={activeExistingCost} 
                hasNextPhase={false} 
              />
            </div>
          ) : null}
        </DragOverlay>

        <AllocationModal
          isOpen={isModalOpen}
          member={pendingAllocation?.member || null}
          phase={pendingAllocation?.phase || null}
          initialData={pendingAllocation?.existing || null}
          onClose={() => {
            setIsModalOpen(false);
            setPendingAllocation(null);
          }}
          onSave={handleSaveAllocation}
        />
        
        <CostModal
          isOpen={isCostModalOpen}
          type={pendingCost?.type || null}
          phase={pendingCost?.phase || null}
          onClose={() => {
            setIsCostModalOpen(false);
            setPendingCost(null);
          }}
          onSave={handleSaveCost}
        />

        <ConfirmModal
          isOpen={!!allocationToDelete}
          title="Remove Team Member"
          message="Are you sure you want to remove this team member from the phase? Their allocated hours and cost will be deducted from your fee proposal."
          confirmText="Remove"
          onConfirm={confirmDeleteAllocation}
          onCancel={() => setAllocationToDelete(null)}
        />

        {project && (
          <ProjectSettingsModal
            isOpen={isProjectSettingsOpen}
            project={project}
            onClose={() => setIsProjectSettingsOpen(false)}
            onSave={async (updates) => {
              await updateProject(project.id!, updates);
              onAllocationAdded(); // Trigger re-render to load fresh project data
            }}
          />
        )}
      </div>
    </DndContext>
  );
}
