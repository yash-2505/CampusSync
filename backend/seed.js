const sequelize = require('./config/database');
const bcrypt = require('bcryptjs');

// Import all models
const Role = require('./models/Role');
const User = require('./models/User');
const Admin = require('./models/Admin');
const PasswordReset = require('./models/PasswordReset');
const Club = require('./models/Club');
const LocationCategory = require('./models/LocationCategory');
const CampusLocation = require('./models/CampusLocation');
const Event = require('./models/Event');
const EventTicket = require('./models/EventTicket');
const TurnstileAuditLog = require('./models/TurnstileAuditLog');
const MapPathNode = require('./models/MapPathNode');
const MapPathEdge = require('./models/MapPathEdge');
const UserLiveLocation = require('./models/UserLiveLocation');
const P2PLocation = require('./models/P2PLocation');
const Announcement = require('./models/Announcement');

async function seed() {
  if (process.env.NODE_ENV === 'production' || !process.argv.includes('--confirm-dev-seed')) {
    console.error('Refusing to reset database. Run only in non-production with: node seed.js --confirm-dev-seed');
    process.exit(1);
  }
  try {
    console.log('Syncing database schema...');
    await sequelize.query('PRAGMA foreign_keys = OFF;');
    await sequelize.sync({ force: true });
    await sequelize.query('PRAGMA foreign_keys = ON;');
    console.log('Database synced cleanly.');

    // 1. Seed Roles (5 Official Report Roles)
    console.log('Seeding Roles...');
    const roles = await Role.bulkCreate([
      { Role_name: 'Admin', Description: 'System Administrator with user, club, facility, event, and audit privileges' },
      { Role_name: 'Student', Description: 'Regular student accessing campus navigation, events, passes, and peer radar' },
      { Role_name: 'Club Organizer', Description: 'Recognized campus club representative managing events, seating, check-ins, and club announcements' },
      { Role_name: 'Faculty/Staff', Description: 'University faculty/staff approving club event proposals and posting department announcements' },
      { Role_name: 'Visitor', Description: 'Guest user accessing interactive campus map, public amenities, and step-by-step navigation' }
    ]);
    const [adminRole, studentRole, organizerRole, facultyRole] = roles;

    // 2. Seed Users (development/staging fixtures only — set SEED_DEMO_PASSWORD or use strong dev password)
    console.log('Seeding Users...');
    const seedPassword = process.env.SEED_DEMO_PASSWORD || 'CampusSync#2026';
    const passwordHash = await bcrypt.hash(seedPassword, 12);

    const users = await User.bulkCreate([
      {
        Role_id: studentRole.Role_id,
        College_id: 'AU-STU-001',
        Name: 'Sample Student One',
        Email: 'student1@campus.local',
        Password: passwordHash,
        Phone: '+919876501081',
        Status: 'Active',
        email_verified: true,
        email_verified_at: new Date()
      },
      {
        Role_id: organizerRole.Role_id,
        College_id: 'AU-ORG-001',
        Name: 'Sample Club Organizer',
        Email: 'organizer@campus.local',
        Password: passwordHash,
        Phone: '+919876501067',
        Status: 'Active',
        email_verified: true,
        email_verified_at: new Date()
      },
      {
        Role_id: facultyRole.Role_id,
        College_id: 'AU-FAC-001',
        Name: 'Sample Faculty Member',
        Email: 'faculty@campus.local',
        Password: passwordHash,
        Phone: '+919876501070',
        Status: 'Active',
        email_verified: true,
        email_verified_at: new Date()
      },
      {
        Role_id: adminRole.Role_id,
        College_id: 'AU-ADM-001',
        Name: 'Campus System Admin',
        Email: 'admin@campus.local',
        Password: passwordHash,
        Phone: '+919876501086',
        Status: 'Active',
        email_verified: true,
        email_verified_at: new Date()
      },
      {
        Role_id: studentRole.Role_id,
        College_id: 'AU-STU-002',
        Name: 'Sample Student Two',
        Email: 'student2@campus.local',
        Password: passwordHash,
        Phone: '+919876501054',
        Status: 'Active',
        email_verified: true,
        email_verified_at: new Date()
      },
      {
        Role_id: studentRole.Role_id,
        College_id: 'AU-STU-003',
        Name: 'Sample Student Three',
        Email: 'student3@campus.local',
        Password: passwordHash,
        Phone: '+919876501075',
        Status: 'Active',
        email_verified: true,
        email_verified_at: new Date()
      }
    ]);
    const [studentUser, organizerUser, facultyUser, adminUser, jeetUser, dhairyaPatelUser] = users;

    // 2b. Seed Admin Profile (Table 4: Admin)
    await Admin.create({
      User_id: adminUser.User_id,
      Department: 'Information Technology & Campus Operations',
      Designation: 'Chief Campus Systems Administrator',
      can_approve_events: true,
      can_modify_facilities: true
    });

    // 3. Seed Clubs
    console.log('Seeding Clubs...');
    const clubs = await Club.bulkCreate([
      {
        Lead_user_id: organizerUser.User_id,
        Club_name: 'Google Developer Student Club',
        Description: 'University community focused on web development, cloud computing, and AI hackathons.',
        Status: 'Approved'
      },
      {
        Lead_user_id: organizerUser.User_id,
        Club_name: 'Robotics & Autonomous Systems',
        Description: 'Builders of competitive drones, rovers, and IoT automation hardware at Prayas Shala.',
        Status: 'Approved'
      },
      {
        Lead_user_id: organizerUser.User_id,
        Club_name: 'Campus Arts & Music Guild',
        Description: 'The creative heartbeat of campus organizing acoustic nights, drama, and visual arts.',
        Status: 'Approved'
      },
      {
        Lead_user_id: organizerUser.User_id,
        Club_name: 'Varsity Athletics & Esports',
        Description: 'Inter-collegiate sports tournaments, basketball leagues, and campus LAN battles.',
        Status: 'Approved'
      },
      {
        Lead_user_id: organizerUser.User_id,
        Club_name: 'Career & Tech Innovation Cell',
        Description: 'Bridging campus talent with tier-1 industry internships, resumes, and VentureStudio mentoring.',
        Status: 'Approved'
      },
      {
        Lead_user_id: organizerUser.User_id,
        Club_name: 'Quantum Computing Collective',
        Description: 'Student research circle exploring quantum circuits, Qiskit workshops, and cryptography.',
        Status: 'Pending'
      }
    ]);

    // 4. Seed Location Categories
    console.log('Seeding Location Categories...');
    const categories = await LocationCategory.bulkCreate([
      {
        Category_name: 'Academic & Lecture Halls',
        Icon_marker: 'book-open',
        Description: 'Classrooms, lecture theaters, and academic school wings inside Ahmedabad University'
      },
      {
        Category_name: 'Libraries & Study Commons',
        Icon_marker: 'library',
        Description: 'Quiet research floors, digital study pods, and collaborative workspaces'
      },
      {
        Category_name: 'Cafeterias & Food Courts',
        Icon_marker: 'utensils',
        Description: 'Student dining spaces, coffee lounges, and University Centre atrium'
      },
      {
        Category_name: 'Tech Labs & MakerSpaces',
        Icon_marker: 'cpu',
        Description: 'Computing labs, Prayas Shala maker spaces, and robotics testing zones'
      },
      {
        Category_name: 'Sports & Recreation',
        Icon_marker: 'trophy',
        Description: 'Outdoor sports courts, fitness pavilion, and student athletics'
      },
      {
        Category_name: 'Health & Student Support',
        Icon_marker: 'heart-pulse',
        Description: 'Wellness clinic, student support desk, and campus main entrance reception'
      }
    ]);
    const [catAcademic, catLibrary, catFood, catTech, catSports, catHealth] = categories;

    // 5. Seed 10 Campus Locations — ALL strictly verified inside Ahmedabad University OSM polygon (23.0356..23.0387, 72.5511..72.5545)
    console.log('Seeding Ahmedabad University Locations...');
    const locations = await CampusLocation.bulkCreate([
      {
        Category_id: catAcademic.Category_id,
        Name: 'School of Engineering & Applied Science (SEAS / GICT)',
        Building_name: 'SEAS & GICT Building',
        Floor_level: '2nd Floor',
        Latitude: 23.0375,
        Longitude: 72.5522,
        Details_popup: 'Computer Science, Software Engineering Labs, Seminar Hall 201, and the AU Auditorium wing. Open 7:30 AM - 9:00 PM.'
      },
      {
        Category_id: catAcademic.Category_id,
        Name: 'School of Arts & Sciences (SAS)',
        Building_name: 'Central Campus — SAS Block',
        Floor_level: '1st Floor',
        Latitude: 23.03754,
        Longitude: 72.55372,
        Details_popup: 'Main SAS lecture galleries, interdisciplinary studios, and the central auditorium.'
      },
      {
        Category_id: catFood.Category_id,
        Name: 'University Centre (UC) & Student Cafeteria',
        Building_name: 'University Centre (UC)',
        Floor_level: 'Ground Floor',
        Latitude: 23.03843,
        Longitude: 72.55223,
        Details_popup: 'Student dining hall, coffee patio, club activity lounges, and cultural performance amphitheatre.'
      },
      {
        Category_id: catLibrary.Category_id,
        Name: 'AU Central Library & Knowledge Commons',
        Building_name: 'Central Academic Commons',
        Floor_level: '1st Floor',
        Latitude: 23.03655,
        Longitude: 72.55265,
        Details_popup: 'Quiet reading zones, digital research pods, IEEE/ACM archive access, and high-speed campus Wi-Fi.'
      },
      {
        Category_id: catTech.Category_id,
        Name: 'Prayas Shala & VentureStudio MakerSpace',
        Building_name: 'SEAS Workshop & VentureStudio Annex',
        Floor_level: 'Ground Floor',
        Latitude: 23.03785,
        Longitude: 72.55152,
        Details_popup: '3D printers, laser cutters, drone flight bay, VentureStudio incubator, and embedded PCB prototyping benches.'
      },
      {
        Category_id: catAcademic.Category_id,
        Name: 'Amrut Mody School of Management (AMSOM)',
        Building_name: 'East Campus — AMSOM Heritage Building',
        Floor_level: '2nd Floor',
        Latitude: 23.03689,
        Longitude: 72.55360,
        Details_popup: 'Management lecture theaters, case-study rooms, and Career Development Cell offices.'
      },
      {
        Category_id: catSports.Category_id,
        Name: 'AU Sports Complex & Athletic Courts',
        Building_name: 'South-West Campus Pavilion',
        Floor_level: 'Ground Floor',
        Latitude: 23.03610,
        Longitude: 72.55152,
        Details_popup: 'Outdoor basketball courts, multi-sport turf, indoor table tennis, and fitness lounge.'
      },
      {
        Category_id: catTech.Category_id,
        Name: 'AU Central Plaza & Fabrication Shop',
        Building_name: 'AU Central Courtyard',
        Floor_level: 'Ground Floor',
        Latitude: 23.03703,
        Longitude: 72.55289,
        Details_popup: 'Central campus quadrangle, Fabrication Shop, and outdoor robotics/rover demo court.'
      },
      {
        Category_id: catHealth.Category_id,
        Name: 'Student Wellness & Administration Wing',
        Building_name: 'Central Administration Wing',
        Floor_level: '1st Floor',
        Latitude: 23.0362,
        Longitude: 72.5533,
        Details_popup: 'First aid clinic, student counseling, registrar helpdesk, and campus ID support.'
      },
      {
        Category_id: catHealth.Category_id,
        Name: 'University Road Main Gate & Visitor Reception',
        Building_name: 'North Campus Entrance (Commerce Six Rd)',
        Floor_level: 'Ground Floor',
        Latitude: 23.0386,
        Longitude: 72.5536,
        Details_popup: 'Main Campus Entrance along Commerce Six Road / University Road with visitor reception & parking bay.'
      }
    ]);

    // 6. Seed Events (All start with 0 bought passes / Current_rsvps: 0)
    console.log('Seeding Events (cleared passes)...');
    const now = new Date();

    const makeWindow = (daysAhead, startHour, durationHours) => {
      const start = new Date(now.getTime() + daysAhead * 24 * 60 * 60 * 1000);
      start.setHours(startHour, 0, 0, 0);
      const end = new Date(start.getTime() + durationHours * 60 * 60 * 1000);
      return { start, end };
    };

    const w1 = makeWindow(1, 10, 36);
    const w2 = makeWindow(2, 17, 4);
    const w3 = makeWindow(4, 14, 3);
    const w4 = makeWindow(6, 16, 4);
    const w5 = makeWindow(8, 11, 5);
    const w6 = makeWindow(10, 15, 3);

    await Event.bulkCreate([
      {
        Club_id: clubs[0].Club_id,
        Location_id: locations[0].Location_id, // SEAS & GICT Building
        Created_by: organizerUser.User_id,
        Approved_by: adminUser.User_id,
        Title: 'CampusSync HackFest 2026: AI & Edge Systems',
        Description: 'Build next-generation campus apps and edge AI systems at SEAS & GICT. Free food, Google swag, and mentorship!',
        Start_datetime: w1.start,
        End_datetime: w1.end,
        Max_capacity: 150,
        Current_rsvps: 0,
        Status: 'Active',
        Approval_status: 'Approved'
      },
      {
        Club_id: clubs[2].Club_id,
        Location_id: locations[2].Location_id, // University Centre
        Created_by: organizerUser.User_id,
        Approved_by: adminUser.User_id,
        Title: 'Sunset Acoustic Sessions & Open Mic Night',
        Description: 'Relax at the University Centre atrium with student singer-songwriters, spoken word poetry, and cold brews.',
        Start_datetime: w2.start,
        End_datetime: w2.end,
        Max_capacity: 120,
        Current_rsvps: 0,
        Status: 'Active',
        Approval_status: 'Approved'
      },
      {
        Club_id: clubs[1].Club_id,
        Location_id: locations[4].Location_id, // Prayas Shala MakerSpace
        Created_by: organizerUser.User_id,
        Approved_by: facultyUser.User_id,
        Title: 'Autonomous Drone Flight & Computer Vision Workshop',
        Description: 'Hands-on crash course on drone flight controllers, PX4 autopilot, and OpenCV obstacle tracking at Prayas Shala.',
        Start_datetime: w3.start,
        End_datetime: w3.end,
        Max_capacity: 60,
        Current_rsvps: 0,
        Status: 'Active',
        Approval_status: 'Approved'
      },
      {
        Club_id: clubs[3].Club_id,
        Location_id: locations[6].Location_id, // AU Sports Complex
        Created_by: organizerUser.User_id,
        Approved_by: adminUser.User_id,
        Title: 'Inter-Collegiate 3v3 Basketball & Esports Showdown',
        Description: 'High-octane athletics tournament at the AU Sports Complex with esports LAN showcase and 3-point shootout.',
        Start_datetime: w4.start,
        End_datetime: w4.end,
        Max_capacity: 200,
        Current_rsvps: 0,
        Status: 'Active',
        Approval_status: 'Approved'
      },
      {
        Club_id: clubs[4].Club_id,
        Location_id: locations[1].Location_id, // School of Arts & Sciences
        Created_by: organizerUser.User_id,
        Approved_by: facultyUser.User_id,
        Title: 'Tech Career Expo & Direct Resume Drops',
        Description: 'Meet technical recruiters and software leads from tier-1 engineering companies at SAS Auditorium.',
        Start_datetime: w5.start,
        End_datetime: w5.end,
        Max_capacity: 350,
        Current_rsvps: 0,
        Status: 'Active',
        Approval_status: 'Approved'
      },
      {
        Club_id: clubs[0].Club_id,
        Location_id: locations[5].Location_id, // AMSOM
        Created_by: organizerUser.User_id,
        Approved_by: null,
        Title: 'Cloud Native & Kubernetes Campus Bootcamp',
        Description: 'Proposal pending faculty/admin clearance: 3-hour interactive Kubernetes deployment lab for IT & CS students.',
        Start_datetime: w6.start,
        End_datetime: w6.end,
        Max_capacity: 120,
        Current_rsvps: 0,
        Status: 'Active',
        Approval_status: 'Pending'
      }
    ]);

    // 7. Event_Tickets & Turnstile_Audit_Log intentionally start empty (all bought passes cleared)

    // 8. Seed AU Campus Wayfinding Graph: 22 Map_Path_Nodes (pedestrian junctions + accessible lifts/ramps) inside AU
    console.log('Seeding AU Map Path Nodes & Edges for Dijkstra Wayfinding...');
    const nodes = await MapPathNode.bulkCreate([
      { Node_name: 'AU Central Spine Walkway', Latitude: 23.03725, Longitude: 72.55282, Connected_nodes: '[]', Floor_level: 'Ground Floor' },         // 1
      { Node_name: 'SEAS / GICT Ground Entrance Lobby', Latitude: 23.03750, Longitude: 72.55220, Connected_nodes: '[]', Floor_level: 'Ground Floor' }, // 2
      { Node_name: 'SEAS / GICT 2F Seminar Corridor', Latitude: 23.03750, Longitude: 72.55210, Connected_nodes: '[]', Floor_level: '2nd Floor' },    // 3
      { Node_name: 'SAS Courtyard Walkway', Latitude: 23.03754, Longitude: 72.55348, Connected_nodes: '[]', Floor_level: 'Ground Floor' },             // 4
      { Node_name: 'SAS 1F Auditorium Gallery', Latitude: 23.03754, Longitude: 72.55372, Connected_nodes: '[]', Floor_level: '1st Floor' },          // 5
      { Node_name: 'University Centre North Walk', Latitude: 23.03843, Longitude: 72.55223, Connected_nodes: '[]', Floor_level: 'Ground Floor' },      // 6
      { Node_name: 'Central Library Plaza 1F', Latitude: 23.03655, Longitude: 72.55265, Connected_nodes: '[]', Floor_level: '1st Floor' },             // 7
      { Node_name: 'Prayas Shala & VentureStudio Path', Latitude: 23.03785, Longitude: 72.55152, Connected_nodes: '[]', Floor_level: 'Ground Floor' }, // 8
      { Node_name: 'AMSOM Ground Arcade', Latitude: 23.03689, Longitude: 72.55348, Connected_nodes: '[]', Floor_level: 'Ground Floor' },               // 9
      { Node_name: 'AMSOM 2F Lecture Hallway', Latitude: 23.03689, Longitude: 72.55360, Connected_nodes: '[]', Floor_level: '2nd Floor' },           // 10
      { Node_name: 'Sports Complex North Walkway', Latitude: 23.03610, Longitude: 72.55152, Connected_nodes: '[]', Floor_level: 'Ground Floor' },      // 11
      { Node_name: 'Central Plaza & Fabrication Walk', Latitude: 23.03703, Longitude: 72.55289, Connected_nodes: '[]', Floor_level: 'Ground Floor' },  // 12
      { Node_name: 'Wellness & Admin Wing 1F', Latitude: 23.03620, Longitude: 72.55330, Connected_nodes: '[]', Floor_level: '1st Floor' },             // 13
      { Node_name: 'Main Gate Plaza (University Rd)', Latitude: 23.03860, Longitude: 72.55360, Connected_nodes: '[]', Floor_level: 'Ground Floor' },  // 14
      { Node_name: 'SEAS / GICT Accessible Lift', Latitude: 23.03744, Longitude: 72.55218, Connected_nodes: '[]', Floor_level: 'Ground Floor' },       // 15
      { Node_name: 'SAS Accessible Lift', Latitude: 23.03750, Longitude: 72.55360, Connected_nodes: '[]', Floor_level: 'Ground Floor' },               // 16
      { Node_name: 'AMSOM Accessible Lift', Latitude: 23.03689, Longitude: 72.55354, Connected_nodes: '[]', Floor_level: 'Ground Floor' },             // 17
      { Node_name: 'Central Library Accessible Ramp', Latitude: 23.03672, Longitude: 72.55272, Connected_nodes: '[]', Floor_level: 'Ground Floor' },   // 18
      { Node_name: 'Admin Wing Accessible Lift', Latitude: 23.03632, Longitude: 72.55322, Connected_nodes: '[]', Floor_level: 'Ground Floor' },         // 19
      { Node_name: 'North Service Road Junction', Latitude: 23.03852, Longitude: 72.55285, Connected_nodes: '[]', Floor_level: 'Ground Floor' },       // 20
      { Node_name: 'Central-North Promenade', Latitude: 23.03795, Longitude: 72.55258, Connected_nodes: '[]', Floor_level: 'Ground Floor' },           // 21
      { Node_name: 'West Campus Walkway', Latitude: 23.03695, Longitude: 72.55175, Connected_nodes: '[]', Floor_level: 'Ground Floor' }                // 22
    ]);

    // Bidirectional weighted edges aligned to campus pedestrian spine & intersections
    const rawEdges = [
      [1, 2, 68, false],   // Central Spine -> SEAS/GICT Ground
      [2, 3, 22, true],    // SEAS/GICT Ground -> 2F (stairs)
      [2, 15, 10, false],  // SEAS/GICT Ground -> Lift
      [15, 3, 24, false],  // SEAS/GICT Lift -> 2F (stair-free)
      [1, 4, 72, false],   // Central Spine -> SAS Courtyard
      [4, 5, 25, true],    // SAS Courtyard -> 1F (stairs)
      [4, 16, 12, false],  // SAS Courtyard -> Lift
      [16, 5, 26, false],  // SAS Lift -> 1F (stair-free)
      [1, 21, 82, false],  // Central Spine -> Central-North Promenade
      [21, 6, 65, false],  // Promenade -> University Centre
      [21, 2, 62, false],  // Promenade -> SEAS/GICT Ground
      [21, 20, 70, false], // Promenade -> North Service Road Junction
      [6, 20, 64, false],  // University Centre -> North Service Road Junction
      [20, 14, 78, false], // North Service Road Junction -> Main Gate Plaza
      [4, 14, 118, false], // SAS Courtyard -> Main Gate Plaza
      [2, 8, 80, false],   // SEAS/GICT Ground -> Prayas Shala
      [6, 8, 96, false],   // University Centre -> Prayas Shala
      [8, 22, 102, false], // Prayas Shala -> West Campus Walkway
      [2, 22, 76, false],  // SEAS/GICT Ground -> West Campus Walkway
      [22, 11, 98, false], // West Campus Walkway -> Sports Complex
      [4, 9, 72, false],   // SAS Courtyard -> AMSOM Ground
      [9, 10, 26, true],   // AMSOM Ground -> 2F (stairs)
      [9, 17, 10, false],  // AMSOM Ground -> Lift
      [17, 10, 28, false], // AMSOM Lift -> 2F (stair-free)
      [1, 12, 26, false],  // Central Spine -> Central Plaza
      [12, 4, 82, false],  // Central Plaza -> SAS Courtyard
      [12, 9, 62, false],  // Central Plaza -> AMSOM Ground
      [12, 7, 58, true],   // Central Plaza -> Central Library 1F (stairs)
      [12, 18, 38, false], // Central Plaza -> Library Ramp
      [18, 7, 32, false],  // Library Ramp -> Central Library 1F (stair-free)
      [18, 22, 102, false],// Library Ramp -> West Campus Walkway
      [7, 11, 125, false], // Library -> Sports Complex
      [12, 13, 98, true],  // Central Plaza -> Wellness & Admin 1F (stairs)
      [12, 19, 86, false], // Central Plaza -> Admin Wing Lift
      [19, 13, 24, false], // Admin Wing Lift -> Wellness & Admin 1F (stair-free)
      [7, 13, 76, false]   // Library 1F -> Wellness 1F (level corridor)
    ];

    const edgeRows = [];
    for (const [a, b, dist, stairs] of rawEdges) {
      edgeRows.push({ source_node_id: nodes[a - 1].Node_id, target_node_id: nodes[b - 1].Node_id, distance_meters: dist, is_stairs: stairs });
      edgeRows.push({ source_node_id: nodes[b - 1].Node_id, target_node_id: nodes[a - 1].Node_id, distance_meters: dist, is_stairs: stairs });
    }
    await MapPathEdge.bulkCreate(edgeRows);

    const adj = {};
    for (const e of edgeRows) {
      if (!adj[e.source_node_id]) adj[e.source_node_id] = [];
      adj[e.source_node_id].push({ node_id: e.target_node_id, distance: Number(e.distance_meters), is_stairs: e.is_stairs });
    }
    for (const n of nodes) {
      await n.update({ Connected_nodes: JSON.stringify(adj[n.Node_id] || []) });
    }

    // 9. Seed Active Peer Radar Locations — ALL inside AU campus polygon
    console.log('Seeding Peer Radar Locations inside AU...');
    const p2pExpiry = new Date(now.getTime() + 60 * 60 * 1000);
    await UserLiveLocation.bulkCreate([
      {
        User_id: organizerUser.User_id,
        Latitude: 23.0378,
        Longitude: 72.5515,
        floor_level: 'Ground Floor',
        status_activity: 'Prepping Drone Lab at Prayas Shala',
        is_sharing: true,
        last_ping_time: now
      },
      {
        User_id: jeetUser.User_id,
        Latitude: 23.0384,
        Longitude: 72.5522,
        floor_level: 'Ground Floor',
        status_activity: 'Coffee & Prep at University Centre',
        is_sharing: true,
        last_ping_time: now
      },
      {
        User_id: dhairyaPatelUser.User_id,
        Latitude: 23.0373,
        Longitude: 72.5522,
        floor_level: '2nd Floor',
        status_activity: 'Coding in SEAS & GICT Lab',
        is_sharing: true,
        last_ping_time: now
      },
      {
        User_id: facultyUser.User_id,
        Latitude: 23.0365,
        Longitude: 72.5526,
        floor_level: '1st Floor',
        status_activity: 'Office Hours • AU Central Library',
        is_sharing: true,
        last_ping_time: now
      }
    ]);

    await P2PLocation.bulkCreate([
      {
        Sender_id: organizerUser.User_id,
        Receiver_id: studentUser.User_id,
        Latitude: 23.0378,
        Longitude: 72.5515,
        Duration_min: 60,
        Expires_at: p2pExpiry,
        Is_active: true
      },
      {
        Sender_id: jeetUser.User_id,
        Receiver_id: studentUser.User_id,
        Latitude: 23.0384,
        Longitude: 72.5522,
        Duration_min: 60,
        Expires_at: p2pExpiry,
        Is_active: true
      },
      {
        Sender_id: dhairyaPatelUser.User_id,
        Receiver_id: studentUser.User_id,
        Latitude: 23.0373,
        Longitude: 72.5522,
        Duration_min: 60,
        Expires_at: p2pExpiry,
        Is_active: true
      }
    ]);

    // 10. Seed Announcements (Unified Campus Feed + Department + Club)
    console.log('Seeding Campus Announcements...');
    await Announcement.bulkCreate([
      {
        User_id: adminUser.User_id,
        Club_id: null,
        Title: 'New Turnstile QR Gates Active Across SEAS & SAS Blocks',
        Message: 'Students must present their CampusSync digital admission pass at GICT Building and SAS Auditorium turnstiles for verified entry.',
        Scope: 'Campus',
        Department: 'Campus Operations',
        Status: 'Active'
      },
      {
        User_id: facultyUser.User_id,
        Club_id: null,
        Title: 'IT & CS Department Mid-Sem Lab Schedule Published',
        Message: 'Practical lab allocations for SEAS & GICT Building 2nd Floor rooms 201–204 are finalized. Use Campus Wayfinder for indoor corridor routing.',
        Scope: 'Department',
        Department: 'Information Technology',
        Status: 'Active'
      },
      {
        User_id: organizerUser.User_id,
        Club_id: clubs[0].Club_id,
        Title: 'HackFest 2026 Team Check-In Opens at 9:00 AM',
        Message: 'Bring your CampusSync QR pass to SEAS & GICT Building. Hardware kits and mentor tables are on the 2nd floor.',
        Scope: 'Club',
        Department: null,
        Status: 'Active'
      }
    ]);

    console.log('CampusSync Database Seeding Completed Successfully!');
    process.exit(0);
  } catch (error) {
    console.error('Database seeding failed:', error);
    process.exit(1);
  }
}

seed();
