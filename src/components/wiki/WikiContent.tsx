import React from 'react';
import Link from 'next/link';
import { ShieldAlert, Bookmark, Bot,
  FileText,
  Download, 
  Book, 
  FolderKanban, 
  Users, 
  CreditCard, 
  ChevronRight, 
  FileSpreadsheet, 
  Edit3, 
  CalendarCheck,
  Calculator,
  GripHorizontal,
  PieChart,
  Settings,
  Building,
  RefreshCw,
  TrendingUp,
  Wallet
} from 'lucide-react';

export function WikiContent() {
  return (
    <div className="pt-20 bg-ink-50 dark:bg-ink-950 min-h-screen">
      
      {/* Wiki Header */}
      <div className="bg-white dark:bg-ink-900 border-b border-ink-200 dark:border-ink-800 pt-16 pb-12">
        <div className="max-w-4xl mx-auto px-4 sm:px-6">
          <div className="inline-flex items-center justify-center p-3 bg-accent-100 dark:bg-accent-900/30 rounded-2xl mb-6">
            <Book size={32} className="text-accent-600 dark:text-accent-400" />
          </div>
          <h1 className="text-4xl font-extrabold text-ink-900 dark:text-ink-50 mb-4">Documentation & Wiki</h1>
          <p className="text-lg text-ink-500 dark:text-ink-400">
            Learn how to use Enzyme APD Fee Calculator to accurately price your architectural projects.
          </p>
        </div>
      </div>

      {/* Wiki Content */}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-12">
        
        {/* Quick Start Guide */}
        <div className="mb-16 bg-accent-50 dark:bg-accent-900/10 border border-accent-200 dark:border-accent-800/50 rounded-2xl p-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2 bg-accent-600 rounded-xl text-white">
              <Book size={24} />
            </div>
            <h2 className="text-2xl font-extrabold text-ink-900 dark:text-ink-50">Quick Start Guide</h2>
          </div>
          
          <div className="grid md:grid-cols-2 gap-8">
            <div className="space-y-6">
              <div className="flex gap-4">
                <div className="flex-shrink-0 w-8 h-8 rounded-full bg-accent-200 dark:bg-accent-800 flex items-center justify-center font-bold text-accent-700 dark:text-accent-300">1</div>
                <div>
                  <h4 className="text-lg font-bold text-ink-900 dark:text-ink-50 mb-1">Set Up Your Team</h4>
                  <p className="text-ink-600 dark:text-ink-400 text-sm">Head to the <strong>Settings &gt; Team Management</strong> tab to add your team members, their internal costs, and external billing rates. You can add them manually or <strong>upload from a CSV template</strong>.</p>
                </div>
              </div>
              
              <div className="flex gap-4">
                <div className="flex-shrink-0 w-8 h-8 rounded-full bg-accent-200 dark:bg-accent-800 flex items-center justify-center font-bold text-accent-700 dark:text-accent-300">2</div>
                <div>
                  <h4 className="text-lg font-bold text-ink-900 dark:text-ink-50 mb-1">Create a Project</h4>
                  <p className="text-ink-600 dark:text-ink-400 text-sm">Click <strong>New Project</strong> in the Projects tab. You can start from scratch or use <strong>preset templates for standard architectural phases</strong> (like RIBA). Everything comes fully editable so you can update them later to fit your requirements.</p>
                </div>
              </div>
            </div>
            
            <div className="space-y-6">
              <div className="flex gap-4">
                <div className="flex-shrink-0 w-8 h-8 rounded-full bg-accent-200 dark:bg-accent-800 flex items-center justify-center font-bold text-accent-700 dark:text-accent-300">3</div>
                <div>
                  <h4 className="text-lg font-bold text-ink-900 dark:text-ink-50 mb-1">Allocate Hours</h4>
                  <p className="text-ink-600 dark:text-ink-400 text-sm"><strong>Drag and drop</strong> team members from the right sidebar into your project phases to allocate hours and calculate costs.</p>
                </div>
              </div>
              
              <div className="flex gap-4">
                <div className="flex-shrink-0 w-8 h-8 rounded-full bg-accent-200 dark:bg-accent-800 flex items-center justify-center font-bold text-accent-700 dark:text-accent-300">4</div>
                <div>
                  <h4 className="text-lg font-bold text-ink-900 dark:text-ink-50 mb-1">Review Fee Proposal</h4>
                  <p className="text-ink-600 dark:text-ink-400 text-sm">Switch to the <strong>Fee Proposal</strong> tab to see your bottom-up calculation of costs and margins. <strong>Payment schedules are auto-set</strong> based on your phases and can be customized as needed.</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Table of Contents */}
        <div className="mb-16 p-6 bg-white dark:bg-ink-900 rounded-2xl border border-ink-200 dark:border-ink-800">
          <h2 className="text-lg font-bold text-ink-900 dark:text-ink-50 mb-4">Contents</h2>
          <div className="grid md:grid-cols-2 gap-4">
            <ul className="space-y-3">
              <li>
                <Link href="#team-resources" className="flex items-center gap-2 text-ink-600 dark:text-ink-400 hover:text-accent-600 dark:hover:text-accent-400 font-medium">
                  <ChevronRight size={16} className="shrink-0" /> 1. Team Resources
                </Link>
              </li>
              <li>
                <Link href="#project-management" className="flex items-center gap-2 text-ink-600 dark:text-ink-400 hover:text-accent-600 dark:hover:text-accent-400 font-medium">
                  <ChevronRight size={16} className="shrink-0" /> 2. Projects & Templates
                </Link>
              </li>
              <li>
                <Link href="#phase-management" className="flex items-center gap-2 text-ink-600 dark:text-ink-400 hover:text-accent-600 dark:hover:text-accent-400 font-medium">
                  <ChevronRight size={16} className="shrink-0" /> 3. Phase Creation & Editing
                </Link>
              </li>
              <li>
                <Link href="#drag-resources" className="flex items-center gap-2 text-ink-600 dark:text-ink-400 hover:text-accent-600 dark:hover:text-accent-400 font-medium">
                  <ChevronRight size={16} className="shrink-0" /> 4. Drag & Drop Resources
                </Link>
              </li>
            </ul>
            <ul className="space-y-3">
              <li>
                <Link href="#fee-proposal" className="flex items-center gap-2 text-ink-600 dark:text-ink-400 hover:text-accent-600 dark:hover:text-accent-400 font-medium">
                  <ChevronRight size={16} className="shrink-0" /> 5. Fee Proposal Creation
                </Link>
              </li>
              <li>
                <Link href="#financial-summary" className="flex items-center gap-2 text-ink-600 dark:text-ink-400 hover:text-accent-600 dark:hover:text-accent-400 font-medium">
                  <ChevronRight size={16} className="shrink-0" /> 6. Financial Summary Info
                </Link>
              </li>
              <li>
                <Link href="#payments-schedules" className="flex items-center gap-2 text-ink-600 dark:text-ink-400 hover:text-accent-600 dark:hover:text-accent-400 font-medium">
                  <ChevronRight size={16} className="shrink-0" /> 7. Payments & Schedules
                </Link>
              </li>
              <li>
                <Link href="#global-preferences" className="flex items-center gap-2 text-ink-600 dark:text-ink-400 hover:text-accent-600 dark:hover:text-accent-400 font-medium">
                  <ChevronRight size={16} className="shrink-0" /> 8. Global Preferences
                </Link>
              </li>
              <li>
                <Link href="#calculating-overheads" className="flex items-center gap-2 text-ink-600 dark:text-ink-400 hover:text-accent-600 dark:hover:text-accent-400 font-medium">
                  <ChevronRight size={16} className="shrink-0" /> 9. Best Practices: Overheads
                </Link>
              </li>
              <li>
                <Link href="#financial-forecast" className="flex items-center gap-2 text-ink-600 dark:text-ink-400 hover:text-accent-600 dark:hover:text-accent-400 font-medium">
                  <ChevronRight size={16} className="shrink-0" /> 10. Financial Forecast
                </Link>
              </li>
              <li>
                <Link href="#ai-access" className="flex items-center gap-2 text-ink-600 dark:text-ink-400 hover:text-accent-600 dark:hover:text-accent-400 font-medium">
                  <ChevronRight size={16} className="shrink-0" /> 11. AI Access (MCP)
                </Link>
              </li>
              <li>
                <Link href="#payments-checklist" className="flex items-center gap-2 text-ink-600 dark:text-ink-400 hover:text-accent-600 dark:hover:text-accent-400 font-medium">
                  <ChevronRight size={16} className="shrink-0" /> 12. Payments checklist (custom plan)
                </Link>
              </li>
            </ul>
          </div>
        </div>

        {/* Sections */}
        <div className="space-y-16">
          
          {/* Section 1: Team Resources */}
          <section id="team-resources" className="scroll-mt-32">
            <div className="flex items-center gap-4 mb-6">
              <div className="p-2 bg-positive-100 dark:bg-positive-900/30 rounded-lg">
                <Users size={24} className="text-positive-600 dark:text-positive-400" />
              </div>
              <h2 className="text-2xl font-bold text-ink-900 dark:text-ink-50">1. Team Resources</h2>
            </div>
            
            <div className="prose prose-ink dark:prose-invert max-w-none text-ink-600 dark:text-ink-400">
              <p>
                To accurately calculate costs, you must define the team members who will be working on your projects along with their internal cost rates and external billing rates.
              </p>
              
              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">Adding Team Members Manually</h4>
              <ol className="list-decimal pl-5 space-y-2">
                <li>Navigate to the <strong>Team Resources</strong> tab.</li>
                <li>Click <strong>"Add Team Member"</strong>.</li>
                <li>Assign them a Role (e.g., Senior Architect, Draftsman) and set their internal and external hourly rates.</li>
              </ol>
              <img src="/screenshots/team-resources.jpg?v=20261016" alt="Team Resources screen listing team members grouped by category with salary, overheads, and derived cost per hour" className="w-full rounded-xl border border-ink-200 dark:border-ink-800 my-6 shadow-sm" />

              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">Bulk Uploading via CSV</h4>
              <p>For large teams, use the bulk CSV import feature to instantly load your entire roster.</p>
              <ol className="list-decimal pl-5 space-y-2 mt-2">
                <li>In the top right of the Team Resources tab, click <strong>Upload CSV</strong>.</li>
                <li>Click <strong>Download Template</strong> to get the required format.</li>
                <li>Fill out your team members' details: <code>Name</code>, <code>Role</code>, <code>Internal Rate</code>, and <code>External Rate</code>.</li>
                <li>Save the file as a CSV and upload it. The system will automatically parse and import your entire team in seconds.</li>
              </ol>

              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">Bulk Editing Rates</h4>
              <p>As salaries change, you need a way to quickly update your team's rates.</p>
              <ol className="list-decimal pl-5 space-y-2 mt-2">
                <li>Click the <strong>Bulk Edit</strong> button near the top right.</li>
                <li>The view transforms into an interactive spreadsheet. Tab through the input fields to update rates simultaneously.</li>
                <li>Click the <strong>Save All</strong> button to commit the updates in one swift action.</li>
              </ol>
            </div>
          </section>

          <hr className="border-ink-200 dark:border-ink-800" />

          {/* Section 2: Project Management */}
          <section id="project-management" className="scroll-mt-32">
            <div className="flex items-center gap-4 mb-6">
              <div className="p-2 bg-accent-100 dark:bg-accent-900/30 rounded-lg">
                <FolderKanban size={24} className="text-accent-600 dark:text-accent-400" />
              </div>
              <h2 className="text-2xl font-bold text-ink-900 dark:text-ink-50">2. Projects & Templates</h2>
            </div>
            
            <div className="prose prose-ink dark:prose-invert max-w-none text-ink-600 dark:text-ink-400">
              <p>
                Creating a project is the foundation for your fee proposal.
              </p>
              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">Creating a Project</h4>
              <ol className="list-decimal pl-5 space-y-2 mt-4">
                <li>Navigate to the <strong>Projects & Phases</strong> tab.</li>
                <li>Click the blue <strong>"New Project"</strong> button.</li>
                <li>Fill in the project metadata: Name, Client, Total Square Meters, and Status.</li>
              </ol>

              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">Project settings</h4>
              <p>
                Open a project&apos;s settings with <strong>Edit details</strong> (next to its status at the top of Projects &amp; Phases, or in the ⋮ menu of the project list), or with the pencil next to the project name in the fee proposal. The status dropdown stays available outside the window for quick changes.
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li><strong>Details:</strong> name, status, area, start date and originator.</li>
                <li><strong>Fee:</strong> choose <em>Cost + margin</em> (the fee is the team and expenses plus the margin set in the fee proposal) or <em>Fixed fee</em> and type the agreed fee. For a fixed fee, the fee proposal becomes a profitability check: add the team and expenses and see the margin left.</li>
                <li><strong>Contract currency:</strong> for a project contracted in another currency, choose it and its rate (company currency per 1 unit). The agreed fee is then typed in that currency and keeps its value there when the rate changes; the company-currency amounts are recalculated, to the cent.</li>
                <li><strong>Proposal details</strong> (client, attention, reference, dates, signatory) fill the fields of the document builder, and <strong>Commission on payments</strong> sets the project&apos;s default commission shares for the forecast.</li>
              </ul>

              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">Project Templates</h4>
              <p>
                To standardize your workflow, you can save any project as a template or start new projects from existing templates.
              </p>
              <ul className="list-disc pl-5 space-y-2 mt-2">
                <li><strong>Using a Template:</strong> When creating a new project, select a starting template (e.g. "RIBA Stages") from the top dropdown to automatically prepopulate phases and standard costs.</li>
                <li><strong>Saving as Template:</strong> In the Projects & Phases tab, click the Settings (gear) icon on a project and select "Save as Template". All its phases, allocations, and costs will be saved as a reusable template.</li>
                <li><strong>Managing Templates:</strong> Navigate to the <strong>Templates</strong> tab in the sidebar to view, edit, or delete your custom project templates.</li>
              </ul>
            </div>
          </section>

          <hr className="border-ink-200 dark:border-ink-800" />

          {/* Section 3: Phase Management */}
          <section id="phase-management" className="scroll-mt-32">
            <div className="flex items-center gap-4 mb-6">
              <div className="p-2 bg-info-100 dark:bg-info-900/30 rounded-lg">
                <PieChart size={24} className="text-info-600 dark:text-info-400" />
              </div>
              <h2 className="text-2xl font-bold text-ink-900 dark:text-ink-50">3. Phase Creation & Editing</h2>
            </div>
            
            <div className="prose prose-ink dark:prose-invert max-w-none text-ink-600 dark:text-ink-400">
              <p>
                Projects are broken down into Phases (e.g., Concept Design, Schematic Design, RIBA Stages). 
              </p>
              
              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">Managing Phases</h4>
              <ul className="list-disc pl-5 space-y-2">
                <li><strong>Creating:</strong> Inside a project, click <strong>"Add Phase"</strong> to create a new stage of work.</li>
                <li><strong>Editing:</strong> You can edit the Phase Name, Description, and adjust its start/end dates using the calendar selectors.</li>
                <li><strong>Project start date:</strong> Set it directly with the <strong>Start date</strong> picker at the top of the Phases panel. The end date next to it updates from the phase durations.</li>
              </ul>

              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">Understanding Phase Elements</h4>
              <ul className="list-disc pl-5 space-y-2">
                <li><strong>Graphic Bars:</strong> Next to each phase, a colored graphic bar visually indicates the proportion of total project hours or budget consumed by this phase relative to others.</li>
                <li><strong>Phase Summaries:</strong> At the bottom of each phase block, a summary shows the total hours allocated within that specific phase, the blended hourly rate, and the total cost/revenue generated just by that phase.</li>
              </ul>
              <img src="/screenshots/projects-phases.jpg?v=20261016" alt="Projects and Phases screen showing a project's phase list with durations and the live payment schedule" className="w-full rounded-xl border border-ink-200 dark:border-ink-800 my-6 shadow-sm" />
            </div>
          </section>

          <hr className="border-ink-200 dark:border-ink-800" />

          {/* Section 4: Drag Resources */}
          <section id="drag-resources" className="scroll-mt-32">
            <div className="flex items-center gap-4 mb-6">
              <div className="p-2 bg-warning-100 dark:bg-warning-900/30 rounded-lg">
                <GripHorizontal size={24} className="text-warning-600 dark:text-warning-400" />
              </div>
              <h2 className="text-2xl font-bold text-ink-900 dark:text-ink-50">4. Drag & Drop Resources</h2>
            </div>
            
            <div className="prose prose-ink dark:prose-invert max-w-none text-ink-600 dark:text-ink-400">
              <p>
                The core of the calculation happens by assigning your Team Resources to your Phases.
              </p>
              <ol className="list-decimal pl-5 space-y-2 mt-4">
                <li>Open a Project to view your Phases.</li>
                <li>On the right side of the screen, you will see your <strong>Team Pool</strong>.</li>
                <li>Click the drag handle (six dots) next to a team member and <strong>drag them into the drop zone</strong> of a specific Phase.</li>
                <li>Once dropped, an Allocation row appears. Enter the number of hours this person will work during this phase.</li>
              </ol>
              <img src="/screenshots/fee-proposal.jpg?v=20261016" alt="Fee Proposal canvas with the team pool sidebar on the left and phase drop zones on the right" className="w-full rounded-xl border border-ink-200 dark:border-ink-800 my-6 shadow-sm" />

              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">Duplicating Resources Across Phases</h4>
              <p>
                To speed up data entry for recurring costs or team members who work across multiple stages, use the quick-duplicate actions:
              </p>
              <ul className="list-disc pl-5 space-y-2 mt-2">
                <li>Hover over any allocated team member or cost chip inside a phase lane to reveal the action menu grid on the right side.</li>
                <li><strong>Duplicate to Next Phase (Right Arrow):</strong> Instantly copies the exact allocation (person and hours) or cost into the immediately following chronological phase.</li>
                <li><strong>Duplicate to All Phases (Stack Icon):</strong> Copies the allocation or cost into <em>every</em> other phase in the project simultaneously.</li>
                <li><strong>Edit (Pencil) / Delete (Trash):</strong> Modify the hours or remove the allocation entirely from that phase.</li>
              </ul>

              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">When a Team Member Is Removed</h4>
              <p>
                Deleting someone from Team Resources does not change proposals they were allocated to. Their chips stay in place with a dashed amber outline and a warning icon, labelled as a former team member, and their hours are still costed at the rate recorded when they were allocated. Reassign or remove those chips when you re-price the proposal.
              </p>
            </div>
          </section>

          <hr className="border-ink-200 dark:border-ink-800" />

          {/* Section 5: Fee Proposal Creation */}
          <section id="fee-proposal" className="scroll-mt-32">
            <div className="flex items-center gap-4 mb-6">
              <div className="p-2 bg-accent-100 dark:bg-accent-900/30 rounded-lg">
                <Calculator size={24} className="text-accent-600 dark:text-accent-400" />
              </div>
              <h2 className="text-2xl font-bold text-ink-900 dark:text-ink-50">5. Fee Proposal Creation</h2>
            </div>
            
            <div className="prose prose-ink dark:prose-invert max-w-none text-ink-600 dark:text-ink-400">
              <p>
                As you drag resources into phases and allocate hours, the system is performing a <strong>bottom-up calculation</strong> in real-time.
              </p>
              <ul className="list-disc pl-5 space-y-2 mt-4">
                <li><strong>Bottom-Up Method:</strong> Instead of guessing a flat fee and hoping it covers your costs, you calculate exactly how much time the project needs.</li>
                <li><strong>Real-time Totals:</strong> The <em>Fee Proposal</em> tab aggregates every hour allocated across all phases, multiplies them by the external billing rates, and presents the final recommended fee to charge the client.</li>
                <li><strong>Fixed fee:</strong> When a client has agreed a set amount, set it in Project settings → Fee, or switch on <strong>Fixed</strong> next to the fee and click it to type it (also at a fee of 0). The header then reads <em>Agreed fee</em>, and the profit margin is calculated as (fee − cost) ÷ cost, turning red if costs exceed the fee. Phase fees, the payment schedule, documents and exports are scaled so they add up to the fixed amount. Switch it off to go back to cost + margin.</li>
                <li><strong>Two currencies:</strong> When a project has a contract currency, a switch next to <em>Load</em> shows the whole proposal in either currency, and amounts can be typed in either.</li>
                <li><strong>Jump to the project:</strong> Click the project name at the top of the Fee Proposal canvas to open that project in <em>Projects &amp; Phases</em>.</li>
              </ul>

              <div className="mt-6 bg-accent-50 dark:bg-accent-900/10 border border-accent-200 dark:border-accent-800/50 rounded-2xl p-6">
                <h5 className="font-bold text-accent-900 dark:text-accent-300 mb-2">Rates are locked in when you allocate</h5>
                <p className="text-sm">
                  Each time you drag a team member into a phase (or reassign an allocation to someone else), the app
                  records their hourly cost <em>at that moment</em>. If that person&apos;s salary or overhead changes
                  later on Team Resources, open proposals keep showing the original rate &mdash; so a proposal you
                  already sent to a client doesn&apos;t silently change.
                </p>
                <p className="text-sm mt-3">
                  If you <em>do</em> want a project to reflect updated team costs (for example, re-pricing a Draft
                  proposal before sending it), admins can click the <RefreshCw size={13} className="inline -mt-0.5" /> <strong>Refresh Rates</strong> icon
                  next to <em>Total Cost</em> on the Fee Proposal Canvas to re-pull everyone&apos;s current rate into
                  that project.
                </p>
              </div>
            </div>
          </section>

          <hr className="border-ink-200 dark:border-ink-800" />

          
          {/* Section: Project Planning */}
          <div id="project-planning" className="pt-24 -mt-24">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2 bg-accent-100 dark:bg-accent-900/50 rounded-lg">
                <CalendarCheck className="text-accent-600 dark:text-accent-400" size={24} />
              </div>
              <h2 className="text-2xl font-bold text-ink-900 dark:text-ink-50">Project Planning & Timeline</h2>
            </div>
            <div className="bg-white dark:bg-ink-900 p-8 rounded-2xl border border-ink-200 dark:border-ink-800">
              <p className="text-ink-600 dark:text-ink-400 mb-6">
                The <strong className="text-ink-800 dark:text-ink-200">Project Planning</strong> feature allows you to translate your estimated fee hours into a concrete schedule on a timeline.
              </p>
              
              <div className="space-y-6">
                <div>
                                    <img src="/screenshots/wiki-planning.jpg?v=20261018" alt="Project Planning timeline with each task's cost and hours, phase bars showing cost and fee, and budgeted cost, planned cost and planned fee at the top" className="w-full rounded-xl border border-ink-200 dark:border-ink-800 my-6 shadow-sm" />
                  <h3 className="text-lg font-bold text-ink-800 dark:text-ink-200 mb-2">Generating Tasks</h3>
                  <p className="text-ink-600 dark:text-ink-400 mb-3">
                    When you first open a project in the Planner, you can click <strong className="text-accent-600 dark:text-accent-400">Sync Budget</strong> to instantly create tasks for every team member allocated in the Fee Calculator, distributed across the correct phases.
                    <br /><br />
                    If you manually change task durations and want to reset your schedule to match your budget perfectly, click the new <strong className="text-negative-600 dark:text-negative-400">Reset to Budget</strong> button next to the Sync button.
                  </p>
                </div>
                
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-ink-50 dark:bg-ink-800/50 p-4 rounded-xl border border-ink-200 dark:border-ink-700">
                    <h4 className="font-bold text-ink-800 dark:text-ink-200 mb-2 text-sm flex items-center gap-2">
                      <GripHorizontal size={14} className="text-ink-500" />
                      Interactive Gantt
                    </h4>
                    <p className="text-xs text-ink-600 dark:text-ink-400">
                      Drag tasks left and right to change their start date. Drag the edges to extend or reduce their duration. Click the edit icon to manually change dates or skip weekends.
                    </p>
                  </div>
                  <div className="bg-ink-50 dark:bg-ink-800/50 p-4 rounded-xl border border-ink-200 dark:border-ink-700">
                    <h4 className="font-bold text-ink-800 dark:text-ink-200 mb-2 text-sm flex items-center gap-2">
                      <Calculator size={14} className="text-ink-500" />
                      Budget Syncing
                    </h4>
                    <p className="text-xs text-ink-600 dark:text-ink-400">
                      The planner header compares your planned hours against the budget from the Fee Proposal. Click the <strong className="text-positive-500">Sync Budget</strong> button to overwrite the Fee Proposal with your exact planned hours.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          
          
          {/* Section: Data Security & Compliance */}
          <div id="security-compliance" className="pt-24 -mt-24 mb-16">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2 bg-positive-100 dark:bg-positive-900/50 rounded-lg">
                <ShieldAlert className="text-positive-600 dark:text-positive-400" size={24} />
              </div>
              <h2 className="text-2xl font-bold text-ink-900 dark:text-ink-50">Data Security & Compliance</h2>
            </div>
            <div className="bg-white dark:bg-ink-900 p-8 rounded-2xl border border-ink-200 dark:border-ink-800">
              <p className="text-ink-600 dark:text-ink-400 mb-6">
                We know that financial estimates and salary data are highly sensitive. Fee Calculator uses enterprise-grade security to ensure your data is isolated, encrypted, and strictly access-controlled.
              </p>
              
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-ink-50 dark:bg-ink-800/50 p-4 rounded-xl border border-ink-200 dark:border-ink-700">
                    <h4 className="font-bold text-ink-800 dark:text-ink-200 mb-2 text-sm flex items-center gap-2">
                      <Building size={14} className="text-ink-500" />
                      Strict Tenant Isolation
                    </h4>
                    <p className="text-xs text-ink-600 dark:text-ink-400">
                      Every database query is strictly filtered by your unique <code className="bg-ink-200 dark:bg-ink-700 px-1 py-0.5 rounded">companyId</code>. Our Firebase Security Rules explicitly deny any read or write request that attempts to access data outside of your authenticated company workspace.
                    </p>
                  </div>
                  <div className="bg-ink-50 dark:bg-ink-800/50 p-4 rounded-xl border border-ink-200 dark:border-ink-700">
                    <h4 className="font-bold text-ink-800 dark:text-ink-200 mb-2 text-sm flex items-center gap-2">
                      <Users size={14} className="text-ink-500" />
                      Role-Based Access
                    </h4>
                    <p className="text-xs text-ink-600 dark:text-ink-400">
                      Even within your company, data is governed by roles. <strong className="text-ink-700 dark:text-ink-300">Admins</strong> can view and modify global rates, while standard <strong className="text-ink-700 dark:text-ink-300">Members</strong> can only create project proposals based on those rates.
                    </p>
                  </div>
                </div>
                <div className="bg-ink-50 dark:bg-ink-800/50 p-4 rounded-xl border border-ink-200 dark:border-ink-700">
                  <h4 className="font-bold text-ink-800 dark:text-ink-200 mb-2 text-sm flex items-center gap-2">
                    <Users size={14} className="text-ink-500" />
                    Activity Log
                  </h4>
                  <p className="text-xs text-ink-600 dark:text-ink-400">
                    Admins can see who changed what in <strong className="text-ink-700 dark:text-ink-300">Settings → Activity</strong>: projects, phases, team hours, direct costs, payments, team, overheads, the forecast, users and company settings, plus every change made by an AI assistant. Each entry shows the person, the time and the new values, and can be filtered by person, area or project. Entries are stamped by our server, and nobody can edit or delete them. Pages that save as you type, like the forecast, are combined into one entry every few minutes.
                  </p>
                </div>
                <div className="bg-ink-50 dark:bg-ink-800/50 p-4 rounded-xl border border-ink-200 dark:border-ink-700">
                  <h4 className="font-bold text-ink-800 dark:text-ink-200 mb-2 text-sm flex items-center gap-2">
                    <Bot size={14} className="text-ink-500" />
                    AI Assistants
                  </h4>
                  <p className="text-xs text-ink-600 dark:text-ink-400">
                    AI assistants connect through your own sign-in or an access key, and get exactly your permissions: they never see salaries, rates, overheads or the forecast unless you are an admin. Admins set company rules for who may connect and who may let an assistant make changes, and these apply on every request. Keys and sign-ins are stored only as one-way fingerprints, sign-ins expire after an hour and renew automatically, and every change an assistant makes is logged and can be undone. See <a href="#ai-access" className="underline">AI Access</a>.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Section: Document Builder */}
          <div id="document-builder" className="pt-24 -mt-24">
            <div className="flex items-center gap-3 mb-6">
              <div className="p-2 bg-accent-100 dark:bg-accent-900/50 rounded-lg">
                <FileText className="text-accent-600 dark:text-accent-400" size={24} />
              </div>
              <h2 className="text-2xl font-bold text-ink-900 dark:text-ink-50">Document Builder</h2>
            </div>
            <div className="bg-white dark:bg-ink-900 p-8 rounded-2xl border border-ink-200 dark:border-ink-800">
              <p className="text-ink-600 dark:text-ink-400 mb-6">
                The <strong className="text-ink-800 dark:text-ink-200">Document Builder</strong> automatically turns your Fee Proposal data into a professional document ready to send to clients.
              </p>
              <img src="/screenshots/wiki-document-builder.jpg?v=20261016" alt="Document Builder showing a generated fee proposal with project scope and financial summary blocks" className="w-full rounded-xl border border-ink-200 dark:border-ink-800 my-6 shadow-sm" />
              
              <div className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="bg-ink-50 dark:bg-ink-800/50 p-4 rounded-xl border border-ink-200 dark:border-ink-700">
                    <h4 className="font-bold text-ink-800 dark:text-ink-200 mb-2 text-sm">Modular Blocks</h4>
                    <p className="text-xs text-ink-600 dark:text-ink-400">
                      Mix and match rich text blocks with dynamic tables. Reorder them using drag-and-drop to customize the exact flow of your proposal.
                    </p>
                  </div>
                  <div className="bg-ink-50 dark:bg-ink-800/50 p-4 rounded-xl border border-ink-200 dark:border-ink-700">
                                        <h4 className="font-bold text-ink-800 dark:text-ink-200 mb-2 text-sm flex items-center gap-2">
                      <Bookmark size={14} className="text-positive-500" />
                      Saved Templates
                    </h4>
                    <p className="text-xs text-ink-600 dark:text-ink-400">
                      Save any text block as a template by clicking its bookmark icon. Your templates appear in the left sidebar and can be dragged and dropped directly into your proposals!
                    </p>
                  </div>
                  <div className="bg-ink-50 dark:bg-ink-800/50 p-4 rounded-xl border border-ink-200 dark:border-ink-700">
                    <h4 className="font-bold text-ink-800 dark:text-ink-200 mb-2 text-sm flex items-center gap-2">
                      <Download size={14} className="text-ink-500" />
                      Export to Word & PDF
                    </h4>
                    <p className="text-xs text-ink-600 dark:text-ink-400">
                      Download a native Microsoft Word <code>.docx</code> document or a beautiful multi-page PDF to send directly to your clients.
                    </p>
                  </div>
                  <div className="bg-ink-50 dark:bg-ink-800/50 p-4 rounded-xl border border-ink-200 dark:border-ink-700">
                    <h4 className="font-bold text-ink-800 dark:text-ink-200 mb-2 text-sm">Fields</h4>
                    <p className="text-xs text-ink-600 dark:text-ink-400">
                      Insert fields such as <code>{'{{client}}'}</code>, <code>{'{{ref}}'}</code>, <code>{'{{fee_total}}'}</code> or <code>{'{{fee_in_words}}'}</code> with <strong>Insert field</strong> in any text block or template. <strong>Preview</strong>, the PDF and the Word file fill them from the project; missing values are highlighted. Fill them in with <strong>Proposal details</strong> (per project) and Settings → <strong>Proposals</strong> (company: legal name, signatory, bank details, reference prefix, validity, charge-out rates).
                    </p>
                  </div>
                </div>
                <ul className="list-disc pl-5 space-y-2 text-sm text-ink-600 dark:text-ink-400">
                  <li><strong>Editing templates:</strong> click the pencil on a saved template to change its name, heading and text. Blocks already in documents keep their text.</li>
                  <li><strong>Currency:</strong> for a project with a contract currency, the switch at the top shows the document&apos;s amounts and fields in either currency.</li>
                </ul>
              </div>
            </div>
          </div>

          {/* Section 6: Financial Summary */}
          <section id="financial-summary" className="scroll-mt-32">
            <div className="flex items-center gap-4 mb-6">
              <div className="p-2 bg-positive-100 dark:bg-positive-900/30 rounded-lg">
                <FileSpreadsheet size={24} className="text-positive-600 dark:text-positive-400" />
              </div>
              <h2 className="text-2xl font-bold text-ink-900 dark:text-ink-50">6. Financial Summary Info</h2>
            </div>
            
            <div className="prose prose-ink dark:prose-invert max-w-none text-ink-600 dark:text-ink-400">
              <p>
                The Financial Summary panel is the most important dashboard for understanding project profitability.
              </p>
              <img src="/screenshots/fee-proposal.jpg?v=20261016" alt="Fee Proposal header showing Total Cost, Profit Margin, and Total Fee for a project" className="w-full rounded-xl border border-ink-200 dark:border-ink-800 my-6 shadow-sm" />
              
              <div className="grid sm:grid-cols-3 gap-4 mt-6">
                <div className="p-4 border border-ink-200 dark:border-ink-700 rounded-xl">
                  <h5 className="font-bold text-ink-900 dark:text-ink-50 mb-2">Total cost</h5>
                  <p className="text-sm">Allocated hours at each person&apos;s internal rate, plus direct costs: what the project costs your company.</p>
                </div>
                <div className="p-4 border border-ink-200 dark:border-ink-700 rounded-xl">
                  <h5 className="font-bold text-ink-900 dark:text-ink-50 mb-2">Profit margin</h5>
                  <p className="text-sm">The margin in large, and the profit amount (fee − cost) underneath. With a fixed fee it is calculated from the agreed fee and turns red when costs exceed it.</p>
                </div>
                <div className="p-4 border border-ink-200 dark:border-ink-700 rounded-xl">
                  <h5 className="font-bold text-ink-900 dark:text-ink-50 mb-2">Total fee / Agreed fee</h5>
                  <p className="text-sm">The fee from cost + margin, or the agreed fee of a fixed-fee project. The same header appears in Projects &amp; Phases.</p>
                </div>
              </div>
            </div>
          </section>

          <hr className="border-ink-200 dark:border-ink-800" />

          {/* Section 7: Payments */}
          <section id="payments-schedules" className="scroll-mt-32">
            <div className="flex items-center gap-4 mb-6">
              <div className="p-2 bg-accent-100 dark:bg-accent-900/30 rounded-lg">
                <CalendarCheck size={24} className="text-accent-600 dark:text-accent-400" />
              </div>
              <h2 className="text-2xl font-bold text-ink-900 dark:text-ink-50">7. Payments & Schedules</h2>
            </div>
            
            <div className="prose prose-ink dark:prose-invert max-w-none text-ink-600 dark:text-ink-400">
              <p>
                Once your total Fee Proposal is calculated, you must structure how the client pays you. 
              </p>
              <img src="/screenshots/projects-phases.jpg?v=20261016" alt="Payment Schedule panel showing milestones, their percentages, and estimated dollar amounts" className="w-full rounded-xl border border-ink-200 dark:border-ink-800 my-6 shadow-sm" />
              
              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">Payment Creation & Editing</h4>
              <ol className="list-decimal pl-5 space-y-2">
                <li>Inside your Project view, locate the <strong>Payment Schedule</strong> section.</li>
                <li>You can add payments manually by specifying a name, a target date, and a percentage of the total fee.</li>
                <li>The system will automatically convert that percentage into a monetary value based on the total project fee calculated in Step 5.</li>
                <li><strong>Fixed amounts:</strong> Switch the schedule from <em>% of fee</em> to <em>Fixed amounts</em> to type each milestone as an amount instead. Its percentage is then calculated from the fee, and the total shows how much is allocated out of the fee. Switching converts the existing milestones at today&apos;s values.</li>
                <li><strong>Missing or over:</strong> With fixed amounts, a line under the total shows how much is missing to reach the fee (or how much it is over). Click <strong>Add as final payment</strong> to add the missing amount as the last milestone.</li>
                <li><strong>Order:</strong> Move a milestone up or down with the arrows next to it.</li>
                <li><strong>Contract currency:</strong> For a project in another currency, use the switch at the top right of Projects &amp; Phases to see and type amounts in either currency; fixed amounts keep their contract value when the rate changes.</li>
                <li><strong>Clear:</strong> Removes every milestone, for example after applying a preset you don&apos;t want.</li>
              </ol>

              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">Payment Templates</h4>
              <p>
                If you use standard billing structures (e.g., 20% upfront, 50% at schematic design, 30% on delivery), use Templates to save time!
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li><strong>Generate from Templates:</strong> Click "Apply Template" to instantly populate your schedule using standard industry templates.</li>
                <li><strong>Save Custom Templates:</strong> Build your perfect schedule and click "Save as Template". It will be saved securely under your company profile for your whole team to use on future projects.</li>
              </ul>
            </div>
          </section>

          <hr className="border-ink-200 dark:border-ink-800" />

          {/* Section 8: Global Preferences */}
          <section id="global-preferences" className="scroll-mt-32">
            <div className="flex items-center gap-4 mb-6">
              <div className="p-2 bg-ink-100 dark:bg-ink-800/80 rounded-lg">
                <Settings size={24} className="text-ink-600 dark:text-ink-400" />
              </div>
              <h2 className="text-2xl font-bold text-ink-900 dark:text-ink-50">8. Global Preferences</h2>
            </div>
            
            <div className="prose prose-ink dark:prose-invert max-w-none text-ink-600 dark:text-ink-400">
              <p>
                You can customize the platform to suit your company's region by setting global preferences. These settings propagate instantly across all of your projects, team members, and fee proposals.
              </p>
              <img src="/screenshots/wiki-settings.jpg?v=20261016" alt="Settings page General Preferences tab showing currency and area unit options" className="w-full rounded-xl border border-ink-200 dark:border-ink-800 my-6 shadow-sm" />
              
              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">Changing Currency & Units</h4>
              <ol className="list-decimal pl-5 space-y-2">
                <li>Navigate to the <strong>Settings</strong> page from the main navigation sidebar.</li>
                <li>Select the <strong>General Preferences</strong> tab.</li>
                <li><strong>Currency:</strong> Choose your preferred currency from a wide range of international options (e.g., USD, EUR, GBP, AUD, JPY, CNY). The platform will automatically format all costs using the correct symbols and regional separators.</li>
                <li><strong>Area Unit:</strong> Select whether your architectural projects are measured in <strong>Square Meters (sqm)</strong> or <strong>Square Feet (sqft)</strong>.</li>
              </ol>
              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">Users and billing</h4>
              <ul className="list-disc pl-5 space-y-2">
                <li>Each plan includes <strong>5 users</strong>. Admins and members count; <strong>viewers are always free</strong>. Pending invites for admins or members count too.</li>
                <li>Extra users cost <strong>$1.99 per user per month</strong> on the monthly plan or <strong>$7.99 per user per year</strong> on the yearly plan. The launch discount applies to them as well.</li>
                <li>When you invite a 6th admin or member, or make a viewer a member, Settings → Team management asks you to confirm the extra cost first. It is charged pro rata for the rest of the billing period on your next invoice. When someone leaves or becomes a viewer, the unused paid place is removed and credited the same way.</li>
                <li>During the free trial you can add as many users as you like; at checkout you pay for the admins and members you have.</li>
              </ul>
            </div>
          </section>

          <hr className="border-ink-200 dark:border-ink-800" />

          {/* Section 9: Best Practices: Calculating Overheads */}
          <section id="calculating-overheads" className="scroll-mt-32">
            <div className="flex items-center gap-4 mb-6">
              <div className="p-2 bg-negative-100 dark:bg-negative-900/30 rounded-lg">
                <Building size={24} className="text-negative-600 dark:text-negative-400" />
              </div>
              <h2 className="text-2xl font-bold text-ink-900 dark:text-ink-50">9. Best Practices: Calculating Overheads</h2>
            </div>
            
            <div className="prose prose-ink dark:prose-invert max-w-none text-ink-600 dark:text-ink-400">
              <div className="p-4 bg-positive-50 dark:bg-positive-900/20 rounded-xl border border-positive-200 dark:border-positive-800/50 mt-6 mb-6">
                <h5 className="font-bold text-positive-900 dark:text-positive-300 mb-2">Automate this with our Overheads Calculator!</h5>
                <p className="text-sm text-positive-800 dark:text-positive-400 mb-0">
                  Head to the <strong>Overheads Calculator</strong> tab in the sidebar. You can input all your non-billable time and expenses, and the app will automatically calculate your total running costs and sync the overhead rates directly to your Team Members!
                </p>
              </div>

              <p>
                To accurately set your team's <strong>Internal Rate</strong>, you must calculate your true cost of doing business. Your internal rate is not just a person's raw salary; it must include their share of the company's overhead expenses.
              </p>
              <img src="/screenshots/overheads.jpg?v=20261016" alt="Overheads Calculator showing expense categories, non-billable time, and the resulting cost multiplier" className="w-full rounded-xl border border-ink-200 dark:border-ink-800 my-6 shadow-sm" />

              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">1. Expense Categories to Consider</h4>
              <p>When calculating total annual overhead, ensure you include these often-missed categories:</p>
              <ul className="list-disc pl-5 space-y-2">
                <li><strong>Office & Facilities:</strong> Rent, utilities, cleaning services, maintenance, and physical security.</li>
                <li><strong>Technology & IT:</strong> Software subscriptions (e.g., BIM, Adobe, Microsoft 365, Enzyme APD), cloud storage, and IT support services.</li>
                <li>
                  <strong>Hardware & Depreciation:</strong> When you buy expensive equipment like workstations or servers, don't account for the entire cost in a single month! Instead, calculate its <em>depreciation</em>. 
                  For example, if a $3,000 laptop is expected to last 3 years, its yearly cost burden is $1,000/year. Add this $1,000 as a yearly expense in your Overheads Calculator rather than a one-time lump sum to keep your rates stable.
                </li>
                <li><strong>Professional Expenses:</strong> Professional liability insurance, business insurance, industry memberships, certifications, and accounting/legal fees.</li>
                <li><strong>Business Development:</strong> Marketing budgets, travel for BD trips, conference tickets, client entertainment, and website hosting.</li>
                <li><strong>Employee Benefits:</strong> Health insurance, retirement contributions, training budgets, and team building events.</li>
              </ul>

              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">When each overhead is paid</h4>
              <p>Under each item, set how its money actually goes out. This only changes <em>when</em> the cash appears in the forecast and the Payments checklist; rates and overhead per person always use the full yearly cost.</p>
              <ul className="list-disc pl-5 space-y-2">
                <li><strong>Monthly</strong> (default): a twelfth of the yearly cost every month.</li>
                <li><strong>Quarterly</strong> from a month, or <strong>yearly</strong> in a month: the full payment only in those months (e.g. insurance in March).</li>
                <li><strong>As a budget:</strong> an allowance with no fixed date, such as travel or conferences.</li>
                <li><strong>By bank transfer</strong>, <strong>company card</strong> (it becomes part of the card&apos;s monthly bill) or <strong>claims</strong> (paid back to people: the real claims in the forecast carry it; only future months get a twelfth as an estimate, so nothing is counted twice).</li>
              </ul>

              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">2. Factoring in Non-Billable Hours</h4>
              <p>Your team members are not 100% billable. They take time off and perform internal tasks that clients do not pay for. You must distribute the cost of these non-billable hours across the billable hours.</p>
              <ul className="list-disc pl-5 space-y-2">
                <li><strong>Leave & Holidays:</strong> Paid time off, sick leave, and public holidays.</li>
                <li><strong>Internal Admin:</strong> Timesheet entry, performance reviews, general staff meetings, and email management.</li>
                <li><strong>Management Time:</strong> Directors and managers spend significant time mentoring, reviewing company strategy, or doing non-project-specific QA.</li>
                <li><strong>Business Development:</strong> Time spent drafting proposals, pitching, and networking.</li>
              </ul>
              
              <div className="p-4 bg-accent-50 dark:bg-accent-900/20 rounded-xl border border-accent-200 dark:border-accent-800/50 mt-6">
                <h5 className="font-bold text-accent-900 dark:text-accent-300 mb-2">The Golden Formula</h5>
                <p className="text-sm text-accent-800 dark:text-accent-400 mb-0">
                  <code>Internal Rate = (Annual Salary + Proportion of Overheads) / Target Billable Hours per Year</code>
                </p>
                <p className="text-sm text-accent-800 dark:text-accent-400 mt-2">
                  By factoring in non-billable hours to reduce the denominator, and adding overheads to the numerator, your Internal Rate will accurately reflect the true break-even cost for every hour a team member spends on a project.
                </p>
              </div>
            </div>
          </section>

          <hr className="border-ink-200 dark:border-ink-800" />

          {/* Section 10: Financial Forecast */}
          <section id="financial-forecast" className="scroll-mt-32">
            <div className="flex items-center gap-4 mb-6">
              <div className="p-2 bg-accent-100 dark:bg-accent-900/30 rounded-lg">
                <TrendingUp size={24} className="text-accent-600 dark:text-accent-400" />
              </div>
              <h2 className="text-2xl font-bold text-ink-900 dark:text-ink-50">10. Financial Forecast</h2>
            </div>

            <div className="prose prose-ink dark:prose-invert max-w-none text-ink-600 dark:text-ink-400">
              <p>
                The <strong>Financial Forecast</strong> is a month-by-month cash plan: money coming in from projects and other income, money going out on salaries, overheads and other costs, and the bank balance that results. It is visible to admins only, because it includes internal salaries and overheads. Every change saves automatically and is shared with the other admins in your company.
              </p>
              <img src="/screenshots/forecast.jpg?v=20261018" alt="Financial forecast from October to March: project and other income by Invoiced, Possible and Collections, running costs and project expenses in Outflows, and closing bank cash per month" className="w-full rounded-xl border border-ink-200 dark:border-ink-800 my-6 shadow-sm not-prose" />

              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">How the Table Works</h4>
              <ul className="list-disc pl-5 space-y-2">
                <li><strong>Months and stages:</strong> Each month has three columns. <em>Invoiced</em> is your invoicing schedule: every invoice you send that month. It is for reference and never counts as cash. <em>Possible</em> is money that may come in that month, and <em>Collections</em> is money you expect to receive. To forecast a payment, drag the invoice onto Collections or Possible in the month you expect it: it is copied there and stays linked to the invoice (one per invoice; dragging the invoice again moves that copy). Invoices only move between invoice months, and Possible or Collections entries never become invoices. The last column totals the months on screen.</li>
                <li><strong>Paid or waiting:</strong> Click the circle on a Collections entry (or use the toggle when editing it) to mark it paid. Paid entries turn dark green, and the invoice they came from shows a tick. The summary shows <em>Payments received</em> and <em>Payments expected</em> each month. In the month of your opening bank balance only expected payments are added, as the balance already includes what was received. Possible entries can&apos;t be marked paid.</li>
                <li><strong>Commission:</strong> A payment can carry several commission shares (e.g. 30% to one person and 10% to another): each person gets an outflow line with their cut of what is collected. Set a default split in Project settings → Commission on payments; new entries of that project start with it, and <em>Apply to all entries</em> under the project row applies it to every entry.</li>
                <li><strong>Project expenses lines</strong> follow the fee proposal each time the forecast opens: new costs are added, changed ones updated and removed ones dropped. Your own changes stay: an expense you moved stays in its month, one whose amount or text you changed keeps it, and one you deleted isn&apos;t added again. <strong>Reset row</strong> on the project&apos;s income row brings the line back to the proposal, deleted expenses included.</li>
                <li><strong>Contract currency:</strong> In Project settings, a project contracted in another currency (e.g. EUR) gets that currency and a rate. The fee proposal, payment schedule and document builder then show a switch between both currencies, and amounts can be typed in either. The fixed fee and fixed payments keep their contract value when you change the rate; the forecast and dashboard stay in the company currency.</li>
                <li><strong>Amounts are pills:</strong> Click the + in a cell to add an amount, click a pill to edit it, and drag a pill to move it to another month, stage or row. Hold <strong>Alt</strong> (Option on a Mac) while dragging to copy it instead.</li>
                <li><strong>Scenarios:</strong> <em>Conservative</em> counts collections only, <em>Expected</em> adds Possible amounts weighted by the percentage at the top, and <em>Optimistic</em> adds all Possible amounts in full. Invoiced amounts are never included.</li>
                <li><strong>Bank cash:</strong> Enter your opening bank cash and the month it applies to. Each month&apos;s closing cash is the previous balance plus collections minus outflows.</li>
                <li><strong>Paid expenses:</strong> Every expense in Outflows, including commissions and repeating amounts, is a pill with a circle: click it to mark the expense paid (dark red) or pending. <em>Payments made</em> and <em>Payments pending</em> under Total outflows add them up per month; the running-costs line isn&apos;t tracked. In the opening month, paid expenses are taken to be already out of the opening bank cash, like paid collections are already in it.</li>
              </ul>

              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">Inflows</h4>
              <ul className="list-disc pl-5 space-y-2">
                <li><strong>Sync projects:</strong> Adds your Active and Proposed projects, placing each payment milestone as an invoice in the month its phase reaches it. You then decide when each invoice is likely to be paid by copying it to Collections or Possible. Under each synced row you can see its fee, how much has been invoiced (with any over or under invoicing), and what is in Collections and Possible. Rows already in the forecast are left as they are.</li>
                <li><strong>Reset row:</strong> Rebuilds a synced row from its current fee proposal and payment schedule (or clears a manual row), together with the project&apos;s expenses line in Outflows. Use it after changing a proposal.</li>
                <li><strong>Add income:</strong> Adds a manual row for retainers, partnerships or any income that isn&apos;t a fee proposal. Rows are marked <em>Proposal</em> (synced) or <em>Manual</em>.</li>
                <li><strong>Referral commissions:</strong> Give a pill a referral name and percentage and the commission appears automatically as an outflow line in the month the money is collected.</li>
              </ul>

              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">Outflows</h4>
              <ul className="list-disc pl-5 space-y-2">
                <li><strong>Running costs:</strong> Linked by default to your internal team&apos;s salaries (Team Resources, external categories excluded) and your overheads in the months they are paid (see <em>When each overhead is paid</em>): transfers in their months, the company card&apos;s bill, and claims budgets for future months. With the Payments checklist, each month also follows it: salaries or fixed costs changed for that month, amounts moved to a later month, the card statement and repeating payments. Hover a month to see its breakdown. Use the <strong>± adjust</strong> box (positive or negative) to correct a single month, or <strong>Unlink</strong> to type amounts yourself.</li>
                <li><strong>Project expenses:</strong> Costs that only happen because a project runs aren&apos;t in the running costs line, so <strong>Sync projects</strong> adds a <em>Project expenses</em> line for each Active project, all in a <em>Project expenses</em> group you can fold away. It holds the project&apos;s direct costs and the hours of people in external team categories (consultants, partner studios), priced at the rates locked in the proposal. Consultants and external team appear at the end of their phase; trips, renderings and other direct costs are spread over the months the phase runs. Each one is its own expense, so you can drag it to the month it will really be paid. <strong>Reset row</strong> on the project&apos;s income row rebuilds this line after the proposal changes.</li>
                <li><strong>Payments page lines:</strong> payments added on the Payments checklist, and unpaid amounts moved to a later month there, appear as expenses in their group (in a line called <em>Added on the Payments page</em>), or in <em>Salary payments</em>, <em>Other fixed costs</em> or <em>Commissions</em>.</li>
                <li><strong>Other lines:</strong> Click <strong>Add outflow</strong> on the Outflows bar for debt repayments, profit shares or any other cost. Click a line&apos;s name to rename it. Add expenses to a month with its <strong>+</strong>: each one has an amount and an optional description, shown as a preview in the cell. Several expenses in a month add up. Click an expense to edit it, drag it to another month or line, or hold <strong>Alt</strong> while dragging to copy it.</li>
              </ul>

              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">Groups</h4>
              <p>Groups let you organise lines by country, office or anything else, for example India and Spain.</p>
              <ul className="list-disc pl-5 space-y-2">
                <li><strong>Creating groups:</strong> Click <strong>Groups</strong> in the top bar to add, rename, recolour (15 colours), reorder or delete groups, or create one directly from a row&apos;s edit dialog. Groups are shared with your team.</li>
                <li><strong>Assigning lines:</strong> Choose the group in an income row&apos;s add or edit dialog, or from the small group menu under an outflow line&apos;s name. Dragging an income row onto a row in another group moves it into that group. The <strong>+</strong> on a group bar adds a new income row or outflow line straight into that group.</li>
                <li><strong>Subtotals and collapsing:</strong> Only groups with lines in that section are shown, so Inflows and Outflows can use different groups. Each group has its own bar with subtotals per month and stage. Click it to fold the group away; the subtotals stay visible.</li>
                <li><strong>Excluding a group:</strong> Click <strong>Included</strong> on a group bar to take that group out of every total, scenario and bank balance, so you can see its effect. Its lines turn grey and a banner lists what is excluded. This only affects your screen and is never saved; click <strong>Include all</strong> or reload the page to restore everything.</li>
              </ul>

              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">Arranging the View</h4>
              <ul className="list-disc pl-5 space-y-2">
                <li>Collapse the <strong>Inflows</strong> or <strong>Outflows</strong> sections from their bars; totals stay visible.</li>
                <li>Use <strong>Hide empty rows</strong> to show only rows with amounts in the months on screen, and <strong>Hide notes</strong> to narrow the left column.</li>
                <li>Reorder rows by dragging the handle beside the name or with the up and down arrows.</li>
                <li>Click a synced row&apos;s name to open the project in <em>Projects &amp; Phases</em>, or <strong>Proposal</strong> to open its fee proposal.</li>
                <li>These view choices are remembered in your browser and don&apos;t affect what other admins see.</li>
              </ul>

              <div className="mt-6 bg-accent-50 dark:bg-accent-900/10 border border-accent-200 dark:border-accent-800/50 rounded-2xl p-6">
                <h5 className="font-bold text-accent-900 dark:text-accent-300 mb-2">Saving and working together</h5>
                <p className="text-sm">
                  Changes save about a second after you make them. If a save fails, a red <em>Couldn&apos;t save</em> message appears in the top bar, and the browser warns you before you leave with unsaved changes. Each open page saves the whole forecast, so if several admins edit at once, refresh before making changes to avoid overwriting each other&apos;s work.
                </p>
              </div>
            </div>
          </section>

          <section id="ai-access" className="scroll-mt-32">
            <div className="flex items-center gap-4 mb-6">
              <div className="p-2 bg-accent-100 dark:bg-accent-900/30 rounded-lg">
                <Bot size={24} className="text-accent-600 dark:text-accent-400" />
              </div>
              <h2 className="text-2xl font-bold text-ink-900 dark:text-ink-50">11. AI Access (MCP)</h2>
            </div>

            <div className="prose prose-ink dark:prose-invert max-w-none text-ink-600 dark:text-ink-400">
              <p>
                You can connect Fee Calculator to an AI assistant such as Claude, ChatGPT or Cursor through MCP (Model Context Protocol), and ask it questions about your practice: &ldquo;Which active projects have the lowest margin?&rdquo;, &ldquo;Summarise the Riverside Library fee by phase&rdquo; or &ldquo;When does our bank cash drop below 50,000?&rdquo;. If you allow it, the assistant can also do the work for you: &ldquo;Create a proposal for Harbour Lofts from the residential template&rdquo;, &ldquo;Add 40 hours for Amara to concept design&rdquo; or &ldquo;Move the stage 2 payment to March&rdquo;.
              </p>
              <img src="/screenshots/ai-access.jpg?v=20261018" alt="Settings, AI access: company rules for who can connect and make changes, the server address to add in your assistant, connected apps and the list of recent AI changes with Undo" className="w-full rounded-xl border border-ink-200 dark:border-ink-800 my-6 shadow-sm not-prose" />

              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">Connecting by signing in (recommended)</h4>
              <ul className="list-disc pl-5 space-y-2">
                <li>Copy the <strong>server address</strong> from <strong>Settings → AI access</strong> and add it in your assistant as a custom connector or MCP server. In Claude: Settings → Connectors → Add custom connector, then click Connect.</li>
                <li>Fee Calculator opens in your browser. Sign in if needed, choose whether the assistant may <strong>make changes</strong>, and click <strong>Allow</strong>.</li>
                <li>The app then appears under <strong>Connected apps</strong> in Settings → AI access, where you can disconnect it at any time.</li>
              </ul>

              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">Connecting with an access key</h4>
              <ul className="list-disc pl-5 space-y-2">
                <li>For assistants that can&apos;t sign in, create an <strong>access key</strong> in Settings → AI access, ticking <strong>Allow changes</strong> if it should be able to edit. Copy the key straight away: it is only shown once.</li>
                <li>Paste the command or configuration shown with the key into the assistant&apos;s settings. These send the key as a header.</li>
              </ul>

              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">What it can change</h4>
              <ul className="list-disc pl-5 space-y-2">
                <li><strong>Projects:</strong> create one (blank or from a template, priced at today&apos;s rates), and change its name, status, start date, area, margin or fixed fee.</li>
                <li><strong>Phases and team:</strong> add and edit phases, set a person&apos;s hours on a phase, and add or remove direct costs.</li>
                <li><strong>Payment schedules:</strong> replace a project&apos;s milestones, by percentage or fixed amount.</li>
                <li><strong>Forecast (admins only):</strong> add, edit, move, copy or remove entries. If the forecast or overheads page is open while the assistant changes it, that page won&apos;t save over the change: it asks you to reload.</li>
                <li><strong>Team (admins only):</strong> add people and change their position, salary, overheads, category or non-billable share. The cost per hour is recalculated as (monthly salary + overheads) ÷ 160. Allocations already made keep the rate agreed at the time.</li>
                <li><strong>Overheads (admins only):</strong> add, change or remove overhead items, set the income target and working hours, and sync overheads to the team&apos;s rates.</li>
                <li><strong>Forecast lines (admins only):</strong> delete an income or expense line with all its amounts (never the fixed operational burn).</li>
                <li><strong>Forecast outflows (admins only):</strong> add expense lines, add or remove expenses in a month, mark them paid or pending, and add + or − corrections, for example on the fixed operational burn.</li>
                <li><strong>Overhead timing (admins only):</strong> set when each overhead is paid (monthly, quarterly, yearly or budget) and how (bank, card or claims).</li>
                <li><strong>Contract currency:</strong> set or remove a project&apos;s contract currency and rate, and its fixed fee in that currency.</li>
                <li><strong>Document templates:</strong> list, save and delete the document builder&apos;s saved templates.</li>
                <li>It can&apos;t delete projects, phases or people, or change users or billing. Viewers can only connect read-only.</li>
              </ul>

              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">Company rules (admins)</h4>
              <ul className="list-disc pl-5 space-y-2">
                <li>In <strong>Settings → AI access → Company rules</strong>, choose <strong>who can connect</strong> an assistant (everyone, admins and members, admins only, or nobody) and <strong>who can let it make changes</strong> (admins and members, or admins only).</li>
                <li>The rules apply straight away, including to apps and keys that are already connected: someone no longer allowed loses access on their next request, and connections that may no longer make changes become read-only.</li>
              </ul>

              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">Checking and undoing changes</h4>
              <ul className="list-disc pl-5 space-y-2">
                <li>Assistants are asked to tell you what they will change and wait for your go-ahead before changing anything.</li>
                <li>Every change is listed under <strong>Recent AI changes</strong> in Settings → AI access, with who made it and through which app. Admins see the whole company&apos;s changes.</li>
                <li><strong>Undo</strong> puts back exactly what was there before. If someone has edited the same thing since, undo stops rather than overwrite their work. You can also ask the assistant to undo its last change.</li>
              </ul>

              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">What the assistant can see</h4>
              <ul className="list-disc pl-5 space-y-2">
                <li><strong>Everyone:</strong> the company overview and pipeline by status, projects with their cost, fee and margin, each project&apos;s phases, hours, direct costs and payment schedule, and the team list (names, positions and categories).</li>
                <li><strong>Admins only:</strong> salaries, overheads and hourly rates per person, the overheads model, the month-by-month cash-flow forecast with closing bank cash and paid / pending payments, and (with the custom plan) the Payments checklist of any month with its accounts.</li>
                <li>Keys and connected apps work with your account&apos;s current role and company. If your role changes, or you are removed from the company, they follow straight away.</li>
              </ul>

              <div className="mt-6 bg-warning-50 dark:bg-warning-900/10 border border-warning-200 dark:border-warning-800/50 rounded-2xl p-6">
                <h5 className="font-bold text-warning-900 dark:text-warning-300 mb-2">Keep keys private</h5>
                <p className="text-sm">
                  Anyone with your key can do what the key allows, so treat it like a password. Signing in is safer than a key, because nothing has to be copied. Use one key per assistant, and revoke it in Settings → AI access if it leaks or you stop using it. The list shows when each key was last used. When you share a conversation, remember the assistant may have shown figures from your account in it.
                </p>
              </div>
            </div>
          </section>

          <hr className="border-ink-200 dark:border-ink-800" />

          <section id="payments-checklist" className="scroll-mt-32">
            <div className="flex items-center gap-4 mb-6">
              <div className="p-2 bg-accent-100 dark:bg-accent-900/30 rounded-lg">
                <Wallet size={24} className="text-accent-600 dark:text-accent-400" />
              </div>
              <h2 className="text-2xl font-bold text-ink-900 dark:text-ink-50">12. Payments checklist (custom plan)</h2>
            </div>

            <div className="prose prose-ink dark:prose-invert max-w-none text-ink-600 dark:text-ink-400">
              <p>
                The <strong>Payments</strong> page lists, month by month, everything the company has to pay (salaries, fixed costs, suppliers and consultants, claims, commissions) against the cash in its accounts. It is part of a custom plan, switched on per company, and visible to admins only. It works from the same data as the Financial forecast, so the two always agree.
              </p>

              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">Where the lines come from</h4>
              <ul className="list-disc pl-5 space-y-2">
                <li><strong>Salaries:</strong> the internal team in Team Resources, grouped by team.</li>
                <li><strong>Fixed costs:</strong> overhead items in the months they are paid, grouped by overhead category. Items paid by card make up the <strong>Company card</strong> line; budgets paid through claims are left to the claims.</li>
                <li><strong>Forecast expenses:</strong> every expense in the forecast&apos;s outflow lines (claims, consultants, project expenses, other lines), in their forecast group, and each line&apos;s every-month amount. The forecast&apos;s running-costs line isn&apos;t listed, as salaries and fixed costs replace it here.</li>
                <li><strong>Commissions:</strong> one line per person and collection.</li>
                <li><strong>Payments added here</strong> and <strong>repeating payments</strong> (see below).</li>
              </ul>

              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">Ticking payments</h4>
              <ul className="list-disc pl-5 space-y-2">
                <li>Click the circle to mark a line paid. Forecast expenses and commissions are marked paid in the forecast too, and the other way round.</li>
                <li><strong>Paid so far:</strong> if only part was paid, type how much; the line shows what is left.</li>
                <li><strong>Move to next month</strong> (arrow, or <em>Move unpaid</em> for the whole month): what is unpaid becomes an expense of next month in the forecast, for example a deferred salary. A forecast expense moves itself. Click <em>Moved to …</em> to undo.</li>
                <li><strong>Amounts:</strong> click a salary or fixed cost&apos;s amount to change it for that month only (marked with *). Click the card&apos;s amount to enter its statement. Forecast expenses can be changed here too, and change in the forecast.</li>
                <li><strong>Add payment:</strong> a one-off payment (a conference fee, a supplier invoice) goes into the forecast as an expense of the month, in the group you choose: Salaries, Fixed costs, a forecast group, or <em>+ New group</em>, which creates the group in the forecast. Choose <strong>Repeat</strong> every month or every 3 months (optionally until a month) for loans, tax instalments or deferred salaries; repeating payments count in the forecast&apos;s running-costs line, and the bin stops them from a month on.</li>
              </ul>

              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">Accounts and payers</h4>
              <ul className="list-disc pl-5 space-y-2">
                <li>Click <strong>Accounts</strong> to add each bank account in its currency (e.g. SGD, HKD, USD, EUR), and other payers such as a partner&apos;s own company. Untick <strong>Company cash</strong> for payers outside the company: they are listed but don&apos;t reduce its cash.</li>
                <li>Each month, type every account&apos;s opening balance in its own currency. Rates are company currency per 1 unit: type them or click <strong>Get today&apos;s rates</strong> (European Central Bank). Each month starts from the last rates used.</li>
                <li><strong>Who pays</strong> is chosen per line in the checklist, month by month; the next month starts from your last choice. Use the <strong>split</strong> button on a salary or fixed cost to divide it between payers that month (e.g. part from the company, part from a partner&apos;s company).</li>
                <li>The Accounts table shows, per account and in its currency, the opening balance, what it paid, what it still has to pay and what is left. Collections aren&apos;t assigned to an account, so they only count in the month&apos;s total cash.</li>
                <li>Also in Accounts: switch on the <strong>Company card</strong> (one line under Fixed costs every month) and tick which teams count as <strong>Partners</strong>.</li>
              </ul>

              <h4 className="font-bold text-ink-900 dark:text-ink-200 mt-6 mb-2">The summary</h4>
              <ul className="list-disc pl-5 space-y-2">
                <li><strong>Bank cash at the start</strong> of the month: the sum of the accounts that count as company cash (or one figure you type, or the forecast&apos;s opening bank cash).</li>
                <li><strong>Cash now:</strong> plus collections received, minus what has been paid.</li>
                <li><strong>Still to pay:</strong> split into team salaries, partners and everything else.</li>
                <li><strong>Cash at the end of the month:</strong> plus collections still expected, minus what is still to pay. It turns red, with the shortfall, if it goes below zero.</li>
                <li><strong>Counting groups:</strong> the eye on a section or team header leaves it out of the totals and account balances (it stays listed, greyed). Sections and teams fold away by clicking their header.</li>
              </ul>
            </div>
          </section>

        </div>
      </div>
    </div>
  );
}
