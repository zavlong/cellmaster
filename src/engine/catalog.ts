import {
  BedBase,
  BedMaterial,
  BedMount,
  BedStyle,
  CellData,
  DoorAction,
  DoorMaterial,
  FloorTileType,
  FurnitureGroup,
  FurnitureType,
  RegimeActivity,
  SinkMount,
  StairStyle,
  TileType,
  WallMaterial,
  WindowMaterial,
  ZoneType,
} from '../types/prison';

export const BED_STYLES: Array<{ id: BedStyle; label: string; capacity: number }> = [
  { id: 'single', label: 'Single (2x1)', capacity: 1 },
  { id: 'bunk', label: 'Bunk Bed (2x1)', capacity: 2 },
];

export const BED_MATERIALS: Array<{ id: BedMaterial; label: string }> = [
  { id: 'metal', label: 'Metal' },
  { id: 'wood', label: 'Wood' },
  { id: 'plastic', label: 'Plastic' },
];

export const BED_BASES: Array<{ id: BedBase; label: string }> = [
  { id: 'metal', label: 'Metal Frame' },
  { id: 'slab', label: 'Concrete Slab' },
];

export const BED_MOUNTS: Array<{ id: BedMount; label: string }> = [
  { id: 'freestanding', label: 'Freestanding' },
  { id: 'wall', label: 'Wall-Mounted' },
];

export const SINK_MOUNTS: Array<{ id: SinkMount; label: string }> = [
  { id: 'freestanding', label: 'Freestanding' },
  { id: 'toilet_combo', label: 'Attached to Toilet' },
];

export function getSecondTileOffset(rot: number): [number, number] {
  switch (((Math.round(rot) % 4) + 4) % 4) {
    case 0:
      return [1, 0];
    case 1:
      return [0, -1];
    case 2:
      return [-1, 0];
    default:
      return [0, 1];
  }
}

export interface WindowMaterialMeta {
  id: WindowMaterial;
  label: string;
}

export const WINDOW_MATERIALS: WindowMaterialMeta[] = [
  { id: 'glass', label: 'Glass' },
  { id: 'iron_bars', label: 'Iron Bars' },
  { id: 'tinted_glass', label: 'Tinted Glass' },
  { id: 'mesh', label: 'Security Mesh' },
];

export const DOOR_MATERIALS: Array<{ id: DoorMaterial; label: string; defaultColor: string }> = [
  { id: 'steel_bars', label: 'Steel Bars', defaultColor: '#64748b' },
  { id: 'solid_steel', label: 'Solid Steel', defaultColor: '#475569' },
  { id: 'wood', label: 'Wood', defaultColor: '#92400e' },
  { id: 'polymer', label: 'Polymer', defaultColor: '#e2e8f0' },
  { id: 'glass_panel', label: 'Panel Door', defaultColor: '#334155' },
];

export const DOOR_ACTIONS: Array<{ id: DoorAction; label: string }> = [
  { id: 'swing', label: 'Swing 90°' },
  { id: 'slide_left', label: 'Slide Left' },
  { id: 'slide_right', label: 'Slide Right' },
];

export interface WallMaterialMeta {
  id: WallMaterial;
  label: string;
  defaultColor: string;
  cost: number;
}

export const WALL_MATERIALS: WallMaterialMeta[] = [
  { id: 'brick', label: 'Brick', defaultColor: '#b96a5d', cost: 50 },
  { id: 'concrete', label: 'Concrete', defaultColor: '#9ca3af', cost: 45 },
  { id: 'stone_brick', label: 'Stone Brick', defaultColor: '#78716c', cost: 55 },
  { id: 'metal', label: 'Metal', defaultColor: '#64748b', cost: 65 },
  { id: 'wood', label: 'Wood', defaultColor: '#9a6845', cost: 40 },
  { id: 'iron_bars', label: 'Iron Bars', defaultColor: '#94a3b8', cost: 45 },
  { id: 'fence', label: 'Fence', defaultColor: '#cbd5e1', cost: 35 },
  { id: 'glass', label: 'Glass', defaultColor: '#bae6fd', cost: 70 },
];

export interface ToolItemMeta {
  id: string;
  label: string;
  cost: number;
  description: string;
  category: 'structure' | 'zones' | 'furniture' | 'utilities' | 'staff';
  color?: string;
  groups?: FurnitureGroup[];
}

export const FURNITURE_GROUPS: Array<{ id: FurnitureGroup; label: string }> = [
  { id: 'cell', label: 'Cell' },
  { id: 'bathroom', label: 'Bathroom' },
  { id: 'kitchen', label: 'Kitchen & Canteen' },
  { id: 'rec', label: 'Rec & Yard' },
  { id: 'visitation', label: 'Visitation' },
  { id: 'intake', label: 'Intake' },
  { id: 'office', label: 'Office & Security' },
  { id: 'workshop', label: 'Workshop' },
  { id: 'laundry', label: 'Laundry' },
  { id: 'library', label: 'Library' },
  { id: 'mines', label: 'Mines' },
  { id: 'farm', label: 'Farm' },
  { id: 'garden', label: 'Garden' },
  { id: 'classroom', label: 'Classroom' },
  { id: 'medical', label: 'Medical / Infirmary' },
];

export function zoneToFurnitureGroup(zone: ZoneType): FurnitureGroup | null {
  switch (zone) {
    case 'cell':
    case 'solitary':
      return 'cell';
    case 'shower':
      return 'bathroom';
    case 'kitchen':
    case 'canteen':
      return 'kitchen';
    case 'common':
    case 'yard':
      return 'rec';
    case 'visitation':
      return 'visitation';
    case 'intake':
      return 'intake';
    case 'workshop':
      return 'workshop';
    case 'laundry':
      return 'laundry';
    case 'library':
      return 'library';
    case 'mines':
      return 'mines';
    case 'farm':
      return 'farm';
    case 'garden':
      return 'garden';
    case 'classroom':
      return 'classroom';
    case 'infirmary':
      return 'medical';
    default:
      return null;
  }
}

export const FLOOR_MATERIALS: Array<{
  id: 'concrete' | 'floor_tile' | 'floor_wood' | 'floor_yard' | 'grass' | 'dirt' | 'stone' | 'sand' | 'gravel' | 'water';
  label: string;
  cost: number;
  defaultColor: string;
}> = [
  { id: 'concrete', label: 'Concrete', cost: 20, defaultColor: '#94a3b8' },
  { id: 'floor_tile', label: 'Tile', cost: 30, defaultColor: '#cbd5e1' },
  { id: 'floor_wood', label: 'Wood', cost: 35, defaultColor: '#8b5a3c' },
  { id: 'floor_yard', label: 'Yard Tarmac', cost: 15, defaultColor: '#525866' },
  { id: 'grass', label: 'Grass', cost: 10, defaultColor: '#3f6237' },
  { id: 'dirt', label: 'Dirt', cost: 10, defaultColor: '#6b4c35' },
  { id: 'stone', label: 'Bare Stone', cost: 15, defaultColor: '#78716c' },
  { id: 'sand', label: 'Sand', cost: 10, defaultColor: '#d6be8a' },
  { id: 'gravel', label: 'Gravel', cost: 12, defaultColor: '#8f8d88' },
  { id: 'water', label: 'Water', cost: 25, defaultColor: '#2b8cbe' },
];

export const STAIR_STYLES: Array<{ id: StairStyle; label: string }> = [
  { id: 'diagonal', label: 'Diagonal' },
  { id: 'spiral', label: 'Spiral' },
  { id: 'ladder', label: 'Ladder' },
];

export const STRUCTURE_TOOLS: ToolItemMeta[] = [
  { id: 'floor', label: 'Floor', cost: 20, description: 'Customizable floor surface (concrete, tile, wood, yard tarmac, water, or bare grass/dirt/stone/sand/gravel)', category: 'structure' },
  { id: 'roof', label: 'Roof', cost: 20, description: 'Roof surface', category: 'structure' },
  { id: 'wall_inner', label: 'Inner / Building Wall', cost: 50, description: 'Enclosed building wall — automatically forms indoor rooms & ceilings', category: 'structure' },
  { id: 'wall_outer', label: 'Outer Wall / Fence', cost: 40, description: 'Ground-floor perimeter wall or fence (custom height & width, barbed wire & electric upgrades; no ceiling)', category: 'structure' },
  { id: 'window', label: 'Window', cost: 65, description: 'Wall with recessed glass pane (drag to span multiple blocks)', category: 'structure' },
  { id: 'door_jail', label: 'Jail Door', cost: 120, description: 'Heavy barred door controlled by guards & regime', category: 'structure' },
  { id: 'door_wooden', label: 'Staff/Room Door', cost: 60, description: 'Standard interior door for rooms & offices', category: 'structure' },
  { id: 'door_fence', label: 'Fence Gate', cost: 85, description: 'Chain-link security gate (connects to fences & walls)', category: 'structure' },
  { id: 'stairs_up', label: 'Staircase (Up)', cost: 250, description: 'Connects current floor to the floor above (auto-places landing)', category: 'structure' },
  { id: 'elevator', label: 'Elevator', cost: 650, description: 'Vertical elevator shaft connecting floors', category: 'structure' },
  { id: 'floor_line', label: 'Floor Line', cost: 2, description: 'Draw floor markings (road lines, tracks, inmate pathways — drag to draw)', category: 'structure' },
  { id: 'demolish', label: 'Demolish / Clear', cost: 5, description: 'Removes furniture, walls, floor lines, or zones on the active floor', category: 'structure' },
];

export const ZONE_TOOLS: ToolItemMeta[] = [
  { id: 'cell', label: 'Cell', cost: 0, description: 'Cell / Dormitory housing — capacity equals beds (bunk = 2) with a 0–10 quality rating', category: 'zones', color: '#3b82f6' },
  { id: 'set_access', label: 'Access Only', cost: 0, description: 'Restrict existing cells, rooms, or hallways to a security or punishment level without changing room type', category: 'zones', color: '#2c4360' },
  { id: 'canteen', label: 'Canteen', cost: 0, description: 'Dining hall (needs Serving Table, Tables & Benches)', category: 'zones', color: '#f59e0b' },
  { id: 'kitchen', label: 'Kitchen', cost: 0, description: 'Cooks prepare meals here (needs Stove & Fridge)', category: 'zones', color: '#ef4444' },
  { id: 'yard', label: 'Yard', cost: 0, description: 'Outdoor recreation & exercise area', category: 'zones', color: '#22c55e' },
  { id: 'shower', label: 'Shower Room', cost: 0, description: 'Hygiene facility (needs Showerheads)', category: 'zones', color: '#06b6d4' },
  { id: 'common', label: 'Common Room', cost: 0, description: 'Free-time lounge (TVs, Bookshelves)', category: 'zones', color: '#a855f7' },
  { id: 'visitation', label: 'Visitation', cost: 0, description: 'Family & lawyer visits (Booths, Phones, Vending)', category: 'zones', color: '#ec4899' },
  { id: 'intake', label: 'Intake Room', cost: 0, description: 'New inmate booking & processing area', category: 'zones', color: '#14b8a6' },
  { id: 'workshop', label: 'Workshop', cost: 0, description: 'Prison labor (Workbenches & Presses, $18/hr)', category: 'zones', color: '#ea580c' },
  { id: 'laundry', label: 'Laundry', cost: 0, description: 'Washes inmate uniforms (Washing Machines & Ironing Boards, $12/hr)', category: 'zones', color: '#0ea5e9' },
  { id: 'library', label: 'Library', cost: 0, description: 'Quiet study & book sorting (Bookshelves & Reading Tables, $10/hr)', category: 'zones', color: '#8b5cf6' },
  { id: 'mines', label: 'Mines', cost: 0, description: 'Heavy rock/ore excavation (Ore Carts, $22/hr)', category: 'zones', color: '#78716c' },
  { id: 'farm', label: 'Farm', cost: 0, description: 'Agricultural crop plots (Crop Plots, $15/hr)', category: 'zones', color: '#84cc16' },
  { id: 'garden', label: 'Garden', cost: 0, description: 'Calming horticulture & flowers (Planter Boxes, $10/hr + Mood)', category: 'zones', color: '#10b981' },
  { id: 'classroom', label: 'Classroom', cost: 0, description: 'Education & reform classes (Chalkboard & Desks)', category: 'zones', color: '#38bdf8' },
  { id: 'infirmary', label: 'Infirmary', cost: 0, description: 'Medical clinic for treating injured & distressed inmates (Hospital Beds, Doctors)', category: 'zones', color: '#f43f5e' },
  { id: 'solitary', label: 'Solitary', cost: 0, description: 'Punishment cell for rulebreakers', category: 'zones', color: '#64748b' },
  { id: 'none', label: 'De-zone', cost: 0, description: 'Clears room zoning from tiles', category: 'zones', color: '#334155' },
];

export const FURNITURE_TOOLS: ToolItemMeta[] = [
  { id: 'bed', label: 'Prison Bed', cost: 150, description: 'Required in cells for Sleep need', category: 'furniture', groups: ['cell'] },
  { id: 'toilet', label: 'Steel Toilet', cost: 100, description: 'Satisfies Bladder need', category: 'furniture', groups: ['cell', 'bathroom'] },
  { id: 'sink', label: 'Prison Sink', cost: 110, description: 'Freestanding sink or Toilet-Sink Combo (Hygiene)', category: 'furniture', groups: ['cell', 'bathroom', 'kitchen', 'medical'] },
  { id: 'desk', label: 'Desk', cost: 130, description: 'Writing & study desk for cells or offices', category: 'furniture', groups: ['cell', 'office', 'library', 'classroom', 'medical'] },
  { id: 'simple_desk', label: 'Simple Desk', cost: 75, description: 'Clean small desk with nothing on it', category: 'furniture', groups: ['cell', 'office', 'rec', 'classroom', 'library', 'workshop'] },
  { id: 'shelf', label: 'Shelf', cost: 55, description: 'Wall-mounted shelf (use ↑/↓ to adjust height)', category: 'furniture', groups: ['cell', 'bathroom', 'kitchen', 'rec', 'office', 'workshop', 'laundry', 'library', 'farm'] },
  { id: 'cabinet', label: 'Cabinet / Locker', cost: 95, description: 'Storage locker or filing cabinet', category: 'furniture', groups: ['cell', 'bathroom', 'office', 'workshop', 'laundry', 'medical'] },
  { id: 'stool', label: 'Stool', cost: 35, description: 'Compact steel or polymer stool', category: 'furniture', groups: ['cell', 'kitchen', 'workshop'] },
  { id: 'chair', label: 'Chair', cost: 45, description: 'Single chair for cells, offices or common rooms', category: 'furniture', groups: ['cell', 'office', 'rec', 'kitchen', 'library', 'classroom', 'medical'] },
  { id: 'table', label: 'Dining Table', cost: 120, description: 'Canteen table for eating meals', category: 'furniture', groups: ['kitchen', 'rec', 'workshop', 'laundry'] },
  { id: 'bench', label: 'Bench', cost: 60, description: 'Seating for canteen or yard', category: 'furniture', groups: ['kitchen', 'rec', 'farm', 'garden'] },
  { id: 'serving_table', label: 'Serving Table', cost: 250, description: 'Dispenses hot meals in the Canteen', category: 'furniture', groups: ['kitchen'] },
  { id: 'stove', label: 'Industrial Stove', cost: 350, description: 'Used by Cooks in the Kitchen', category: 'furniture', groups: ['kitchen'] },
  { id: 'fridge', label: 'Walk-in Fridge', cost: 300, description: 'Stores ingredients in the Kitchen', category: 'furniture', groups: ['kitchen'] },
  { id: 'showerhead', label: 'Showerhead', cost: 90, description: 'Restores Hygiene in Shower rooms', category: 'furniture', groups: ['bathroom'] },
  { id: 'drain', label: 'Shower Drain', cost: 25, description: 'Floor grate drain for showers, cells, and doorways to channel runoff water', category: 'furniture', groups: ['bathroom', 'cell', 'laundry', 'kitchen'] },
  { id: 'shower_stall', label: 'Shower Box', cost: 180, description: 'Enclosed institutional shower stall with tray, drain & showerhead (requires water)', category: 'furniture', groups: ['bathroom', 'cell'] },
  { id: 'shower_curtain', label: 'Shower Curtain', cost: 45, description: 'Tension rod & pleated privacy curtain for shower stalls or rows', category: 'furniture', groups: ['bathroom', 'cell'] },
  { id: 'weight_bench', label: 'Weight Bench', cost: 180, description: 'Builds fitness & Recreation in the Yard', category: 'furniture', groups: ['rec'] },
  { id: 'tv', label: 'Flatscreen TV', cost: 220, description: 'Entertainment for Common Rooms', category: 'furniture', groups: ['rec'] },
  { id: 'bookshelf', label: 'Bookshelf', cost: 140, description: 'Quiet Recreation & literacy', category: 'furniture', groups: ['library', 'classroom', 'rec', 'office'] },
  { id: 'workbench', label: 'Work Bench', cost: 240, description: 'Workshop station for prison labor', category: 'furniture', groups: ['workshop', 'mines'] },
  { id: 'cctv', label: 'CCTV Camera', cost: 200, description: 'Reduces contraband & misbehavior nearby', category: 'furniture', groups: ['office', 'intake', 'visitation'] },
  { id: 'metal_detector', label: 'Metal Detector', cost: 280, description: 'Walk-through scanner that flags contraband', category: 'furniture', groups: ['office', 'intake', 'visitation'] },
  { id: 'visitation_booth', label: 'Visitation Booth', cost: 160, description: 'Glass-partitioned booth with visitor phones', category: 'furniture', groups: ['visitation'] },
  { id: 'phone', label: 'Payphone', cost: 85, description: 'Inmate telephone station (Freedom & Recreation)', category: 'furniture', groups: ['visitation', 'rec'] },
  { id: 'vending_machine', label: 'Vending Machine', cost: 190, description: 'Snacks & drinks for Visitation or Common Rooms', category: 'furniture', groups: ['visitation', 'rec', 'kitchen'] },
  { id: 'intake_desk', label: 'Intake Desk', cost: 175, description: 'Booking & processing counter for new arrivals', category: 'furniture', groups: ['intake', 'office'] },
  { id: 'scanner_station', label: 'Booking Station', cost: 210, description: 'Mugshot backdrop & fingerprint scanner', category: 'furniture', groups: ['intake'] },
  { id: 'uniform_rack', label: 'Uniform Rack', cost: 110, description: 'Rack of fresh prison uniforms for Intake', category: 'furniture', groups: ['intake', 'cell'] },
  { id: 'guard_tower', label: 'Guard Tower', cost: 650, description: 'Elevated 2-story security watchtower with spotlight', category: 'furniture', groups: ['office'] },
  { id: 'light', label: 'Light', cost: 45, description: 'Customizable colored light fixture (illuminates nearby rooms)', category: 'furniture', groups: ['cell', 'rec', 'kitchen', 'bathroom', 'office', 'visitation', 'intake', 'workshop', 'laundry', 'library', 'mines', 'farm', 'garden', 'classroom', 'medical'] },
  { id: 'medical_bed', label: 'Hospital Bed', cost: 260, description: 'Clinical bed with side rails for Infirmary patients (uses power)', category: 'furniture', groups: ['medical'] },
  { id: 'exam_table', label: 'Exam Table', cost: 210, description: 'Padded clinical examination & treatment table', category: 'furniture', groups: ['medical'] },
  { id: 'medicine_cabinet', label: 'Medicine Cabinet', cost: 160, description: 'Locked pharmaceutical supply & first-aid cabinet', category: 'furniture', groups: ['medical'] },
  { id: 'vitals_monitor', label: 'Vitals Monitor', cost: 240, description: 'Wheeled ECG telemetry cart & patient vitals display (uses power)', category: 'furniture', groups: ['medical'] },
  { id: 'iv_stand', label: 'IV Drip Stand', cost: 85, description: 'Chrome rolling stand with saline IV bag', category: 'furniture', groups: ['medical'] },
  { id: 'privacy_screen', label: 'Privacy Screen', cost: 75, description: '3-panel folding medical partition screen', category: 'furniture', groups: ['medical'] },
  { id: 'defibrillator', label: 'Crash Cart / Defib', cost: 290, description: 'Emergency resuscitation trolley & defibrillator (uses power)', category: 'furniture', groups: ['medical'] },
  { id: 'washing_machine', label: 'Washing Machine', cost: 220, description: 'Industrial washer for Laundry rooms (uses power & water)', category: 'furniture', groups: ['laundry'] },
  { id: 'dryer', label: 'Drying Machine', cost: 230, description: 'High-heat tumble dryer for Laundry rooms ($14/hr · uses power)', category: 'furniture', groups: ['laundry'] },
  { id: 'ironing_board', label: 'Ironing Board', cost: 90, description: 'Presses washed inmate uniforms in Laundry', category: 'furniture', groups: ['laundry'] },
  { id: 'workshop_press', label: 'Workshop Press', cost: 320, description: 'Heavy hydraulic press for high-value Workshop goods', category: 'furniture', groups: ['workshop'] },
  { id: 'furnace', label: 'Industrial Furnace', cost: 380, description: 'Smelts mined ore into metal ingots ($24/hr · uses power)', category: 'furniture', groups: ['workshop', 'mines'] },
  { id: 'metal_workbench', label: 'Metal Workbench', cost: 290, description: 'Heavy steel bench & vise for metalwork fabrication ($22/hr · uses power)', category: 'furniture', groups: ['workshop', 'mines'] },
  { id: 'sewing_table', label: 'Sewing Table', cost: 210, description: 'Industrial textile stitching machine for uniforms ($16/hr · uses power)', category: 'furniture', groups: ['workshop', 'laundry'] },
  { id: 'table_saw', label: 'Table Saw', cost: 270, description: 'Motorized timber & carpentry saw ($21/hr · uses power)', category: 'furniture', groups: ['workshop'] },
  { id: 'ore_cart', label: 'Ore Cart', cost: 260, description: 'Minecart & track for excavating ore in Mines', category: 'furniture', groups: ['mines'] },
  { id: 'quarry_pit', label: 'Quarry Rock', cost: 180, description: 'Excavation rock face for Mines ($24/hr · requires bare Stone/Dirt/Grass)', category: 'furniture', groups: ['mines'] },
  { id: 'supply_box', label: 'Supply Box', cost: 60, description: 'Stenciled wooden crate for workplace materials & tools', category: 'furniture', groups: ['mines', 'workshop', 'farm', 'garden', 'laundry', 'kitchen'] },
  { id: 'crop_plot', label: 'Crop Plot', cost: 75, description: 'Tilled agricultural plot for Prison Farms (requires bare Grass/Dirt/Stone)', category: 'furniture', groups: ['farm'] },
  { id: 'tree_plot', label: 'Tree Plot', cost: 110, description: 'Timber & orchard tree plot ($16/hr · requires bare Grass/Dirt/Stone)', category: 'furniture', groups: ['farm', 'garden'] },
  { id: 'planter_box', label: 'Planter Box', cost: 65, description: 'Decorative flower bed for therapeutic Gardens', category: 'furniture', groups: ['garden', 'rec'] },
  { id: 'reading_table', label: 'Reading Table', cost: 140, description: 'Library reading desk with lamps', category: 'furniture', groups: ['library', 'rec'] },
  { id: 'chalkboard', label: 'Chalkboard', cost: 110, description: 'Classroom teaching board for reform sessions', category: 'furniture', groups: ['classroom', 'office'] },
];

export const UTILITY_TOOLS: ToolItemMeta[] = [
  { id: 'power_generator', label: 'Power Station', cost: 800, description: 'Generates 50 kW of electrical power', category: 'utilities' },
  { id: 'power_cable', label: 'Power Cable', cost: 15, description: 'Underground electrical conduit (drag straight or diagonal)', category: 'utilities' },
  { id: 'water_pump', label: 'Water Pump', cost: 650, description: 'Supplies 50 units of water pressure', category: 'utilities' },
  { id: 'water_pipe', label: 'Water Pipe', cost: 15, description: 'Underground plumbing network (drag straight or diagonal)', category: 'utilities' },
  { id: 'door_controller', label: 'Door Controller', cost: 350, description: 'Guard-operated remote door console (link to doors via Control Wire)', category: 'utilities' },
  { id: 'light_controller', label: 'Light Controller', cost: 250, description: 'Remote lighting switchboard (link to lights via Control Wire)', category: 'utilities' },
  { id: 'remote_wire', label: 'Control Wire', cost: 10, description: 'Invisible control wiring: click a Controller, then click Doors or Lights to link', category: 'utilities' },
  { id: 'utility_remove', label: 'Remove Cable/Pipe', cost: 5, description: 'Clears power cables, water pipes, controllers, or wires on tile', category: 'utilities' },
];

export const STAFF_TOOLS: ToolItemMeta[] = [
  { id: 'guard', label: 'Hire Guard', cost: 500, description: 'Patrols, searches contraband, maintains order ($120/day)', category: 'staff' },
  { id: 'doctor', label: 'Hire Doctor', cost: 600, description: 'Staffs the Infirmary & heals injured or stressed inmates ($160/day)', category: 'staff' },
  { id: 'cook', label: 'Hire Cook', cost: 400, description: 'Prepares meals in the Kitchen ($90/day)', category: 'staff' },
  { id: 'janitor', label: 'Hire Janitor', cost: 350, description: 'Keeps floors & facilities spotless ($75/day)', category: 'staff' },
];

export const REGIME_META: Record<
  RegimeActivity,
  { label: string; color: string; bg: string; desc: string }
> = {
  SLEEP: { label: 'Sleep', color: '#818cf8', bg: 'bg-indigo-600', desc: 'Inmates return to cells to rest' },
  LOCKUP: { label: 'Lockup', color: '#94a3b8', bg: 'bg-slate-600', desc: 'Inmates confined to their cells' },
  EAT: { label: 'Eat', color: '#fbbf24', bg: 'bg-amber-500', desc: 'Canteen meal service' },
  YARD: { label: 'Yard', color: '#4ade80', bg: 'bg-emerald-600', desc: 'Outdoor exercise & fresh air' },
  SHOWER: { label: 'Shower', color: '#22d3ee', bg: 'bg-cyan-600', desc: 'Scheduled hygiene time' },
  FREETIME: { label: 'Free Time', color: '#c084fc', bg: 'bg-purple-600', desc: 'Inmates satisfy any need freely' },
  WORK: { label: 'Work', color: '#fb923c', bg: 'bg-orange-600', desc: 'Structured prison labor & workshop shifts' },
  CLASS: { label: 'Class', color: '#38bdf8', bg: 'bg-sky-600', desc: 'Education, reform & therapy classes' },
};

export const ZONE_COLORS: Record<ZoneType, string> = {
  none: 'transparent',
  cell: '#3b82f6',
  canteen: '#f59e0b',
  kitchen: '#ef4444',
  yard: '#22c55e',
  shower: '#06b6d4',
  common: '#a855f7',
  visitation: '#ec4899',
  intake: '#14b8a6',
  library: '#8b5cf6',
  laundry: '#0ea5e9',
  workshop: '#ea580c',
  mines: '#78716c',
  farm: '#84cc16',
  garden: '#10b981',
  classroom: '#38bdf8',
  infirmary: '#f43f5e',
  solitary: '#64748b',
};

export function isWallTile(t: TileType): boolean {
  return t === 'wall_brick' || t === 'wall_bars' || t === 'window';
}

export function isDoorTile(t: TileType): boolean {
  return t === 'door_jail' || t === 'door_wooden' || t === 'door_fence';
}

export function isWalkableTile(t: TileType): boolean {
  return t !== 'empty' && t !== 'water' && !isWallTile(t);
}

export function isBareGroundTile(floorTile: FloorTileType): boolean {
  return (
    floorTile === 'stone' ||
    floorTile === 'grass' ||
    floorTile === 'dirt' ||
    floorTile === 'sand' ||
    floorTile === 'gravel'
  );
}

export function requiresBareGround(f: FurnitureType): boolean {
  return f === 'quarry_pit' || f === 'crop_plot' || f === 'tree_plot';
}

export function isFurnitureBlocking(f: FurnitureType): boolean {
  return (
    f === 'stove' ||
    f === 'fridge' ||
    f === 'serving_table' ||
    f === 'table' ||
    f === 'bookshelf'
  );
}

/**
 * Finds the nearest wall on the active floor and returns the 90-degree rotation
 * (0..3) that aligns an object straight onto that wall.
 *  - North wall (z-1) => rot 0 (back toward -Z, facing +Z)
 *  - West wall  (x-1) => rot 1 (back toward -X, facing +X)
 *  - South wall (z+1) => rot 2 (back toward +Z, facing -Z)
 *  - East wall  (x+1) => rot 3 (back toward +X, facing -X)
 */
export function findNearestWallRotation(
  grid: CellData[][][],
  floor: number,
  x: number,
  z: number,
  maxRadius = 4
): number {
  const gridH = grid[0]?.length ?? 32;
  const gridW = grid[0]?.[0]?.length ?? 32;
  let bestDist = Infinity;
  let bestRot = 0;

  for (let r = 1; r <= maxRadius; r++) {
    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx === 0 && dz === 0) continue;
        const nx = x + dx;
        const nz = z + dz;
        if (nx < 0 || nx >= gridW || nz < 0 || nz >= gridH) continue;
        if (!isWallTile(grid[floor][nz][nx].tile)) continue;

        const dist = Math.abs(dx) + Math.abs(dz);
        if (dist < bestDist) {
          bestDist = dist;
          if (Math.abs(dz) >= Math.abs(dx)) {
            bestRot = dz < 0 ? 0 : 2;
          } else {
            bestRot = dx < 0 ? 1 : 3;
          }
        }
      }
    }
    if (bestDist <= r) break;
  }

  return bestRot;
}
