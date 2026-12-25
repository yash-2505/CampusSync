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
        Name: 'SEAS & GICT Building',
        Building_name: 'School of Engineering & Applied Science',
        Floor_level: '2nd Floor',
        Latitude: 23.0373,
        Longitude: 72.5522,
        Details_popup: 'Home of Computer Science, Software Engineering Labs, and Seminar Hall 201. Open 7:30 AM - 9:00 PM.'
      },
      {
        Category_id: catAcademic.Category_id,
        Name: 'School of Arts & Sciences (SAS)',
        Building_name: 'Central Campus — SAS Block',
        Floor_level: '1st Floor',
        Latitude: 23.0375,
        Longitude: 72.5537,
        Details_popup: 'Main SAS lecture galleries, interdisciplinary studios, and the central auditorium.'
      },
      {
        Category_id: catFood.Category_id,
        Name: 'University Centre & Student Cafeteria',
        Building_name: 'University Centre (UC)',
        Floor_level: 'Ground Floor',
        Latitude: 23.0384,
        Longitude: 72.5522,
        Details_popup: 'Student dining hall, coffee patio, club activity lounges, and cultural performance amphitheater.'
      },
      {
        Category_id: catLibrary.Category_id,
        Name: 'AU Central Library & Knowledge Commons',
        Building_name: 'Central Academic Commons',
        Floor_level: '1st Floor',
        Latitude: 23.0365,
        Longitude: 72.5526,
        Details_popup: 'Quiet reading zones, digital research pods, IEEE/ACM archive access, and high-speed campus Wi-Fi.'
      },
      {
        Category_id: catTech.Category_id,
        Name: 'Prayas Shala & Robotics MakerSpace',
        Building_name: 'SEAS Workshop Annex',
        Floor_level: 'Ground Floor',
        Latitude: 23.0378,
        Longitude: 72.5515,
        Details_popup: '3D printers, laser cutters, drone flight bay, and embedded PCB prototyping benches.'
      },
      {
        Category_id: catAcademic.Category_id,
        Name: 'Amrut Mody School of Management (AMSOM)',
        Building_name: 'East Campus — AMSOM Wing',
        Floor_level: '2nd Floor',
        Latitude: 23.0370,
        Longitude: 72.5541,
        Details_popup: 'Management lecture theaters, case-study rooms, and Career Development Cell offices.'
      },
      {
        Category_id: catSports.Category_id,
        Name: 'AU Sports Complex & Athletic Courts',
        Building_name: 'South-West Campus Pavilion',
        Floor_level: 'Ground Floor',
        Latitude: 23.0361,
        Longitude: 72.5515,
        Details_popup: 'Outdoor basketball courts, multi-sport turf, indoor table tennis, and fitness lounge.'
      },
      {
        Category_id: catTech.Category_id,
        Name: 'Central Quad Robotics Test Track',
        Building_name: 'AU Central Courtyard',
        Floor_level: 'Ground Floor',
        Latitude: 23.0368,
        Longitude: 72.5531,
        Details_popup: 'Autonomous rover obstacle track and outdoor telemetry demo area.'
      },
      {
        Category_id: catHealth.Category_id,
        Name: 'Campus Wellness & Student Support',
        Building_name: 'Central Administration Wing',
        Floor_level: '1st Floor',
        Latitude: 23.0361,
        Longitude: 72.5532,
        Details_popup: 'First aid clinic, student counseling, registrar helpdesk, and ID support.'
      },
      {
        Category_id: catHealth.Category_id,
        Name: 'University Road Main Gate & Reception',
        Building_name: 'North Campus Entrance',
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

    // 8. Seed AU Campus Wayfinding Graph: 14 Map_Path_Nodes + 42 Map_Path_Edge rows strictly inside AU
    console.log('Seeding AU Map Path Nodes & Edges for Dijkstra Wayfinding...');
    const nodes = await MapPathNode.bulkCreate([
      { Node_name: 'AU Central Quad Walkway', Latitude: 23.0371, Longitude: 72.5528, Connected_nodes: '[]', Floor_level: 'Ground Floor' },           // 1
      { Node_name: 'GICT Ground Entrance Lobby', Latitude: 23.0373, Longitude: 72.5522, Connected_nodes: '[]', Floor_level: 'Ground Floor' },        // 2
      { Node_name: 'GICT 2F Seminar Corridor', Latitude: 23.0373, Longitude: 72.5521, Connected_nodes: '[]', Floor_level: '2nd Floor' },           // 3
      { Node_name: 'SAS Courtyard Steps', Latitude: 23.0375, Longitude: 72.5535, Connected_nodes: '[]', Floor_level: 'Ground Floor' },               // 4
      { Node_name: 'SAS 1F Auditorium Gallery', Latitude: 23.0375, Longitude: 72.5537, Connected_nodes: '[]', Floor_level: '1st Floor' },          // 5
      { Node_name: 'University Centre Atrium', Latitude: 23.0384, Longitude: 72.5522, Connected_nodes: '[]', Floor_level: 'Ground Floor' },          // 6
      { Node_name: 'Central Library Plaza & Steps', Latitude: 23.0365, Longitude: 72.5526, Connected_nodes: '[]', Floor_level: '1st Floor' },     // 7
      { Node_name: 'Prayas Shala Workshop Path', Latitude: 23.0378, Longitude: 72.5515, Connected_nodes: '[]', Floor_level: 'Ground Floor' },        // 8
      { Node_name: 'AMSOM Ground Arcade', Latitude: 23.0370, Longitude: 72.5540, Connected_nodes: '[]', Floor_level: 'Ground Floor' },               // 9
      { Node_name: 'AMSOM 2F Lecture Hallway', Latitude: 23.0370, Longitude: 72.5541, Connected_nodes: '[]', Floor_level: '2nd Floor' },           // 10
      { Node_name: 'Sports Complex North Walkway', Latitude: 23.0361, Longitude: 72.5515, Connected_nodes: '[]', Floor_level: 'Ground Floor' },      // 11
      { Node_name: 'Robotics Test Quad Fork', Latitude: 23.0368, Longitude: 72.5531, Connected_nodes: '[]', Floor_level: 'Ground Floor' },           // 12
      { Node_name: 'Wellness & Admin Pathway', Latitude: 23.0361, Longitude: 72.5532, Connected_nodes: '[]', Floor_level: '1st Floor' },           // 13
      { Node_name: 'North University Rd Gate Plaza', Latitude: 23.0386, Longitude: 72.5536, Connected_nodes: '[]', Floor_level: 'Ground Floor' }      // 14
    ]);

    // Bidirectional weighted edges (distance in meters, is_stairs flag)
    const rawEdges = [
      [1, 2, 65, false],   // Central Quad -> GICT Ground
      [2, 3, 22, true],    // GICT Ground -> GICT 2F (stairs/lift)
      [1, 4, 84, false],   // Central Quad -> SAS Ground
      [4, 5, 24, true],    // SAS Ground -> SAS 1F Auditorium
      [1, 6, 158, false],  // Central Quad -> University Centre
      [2, 6, 122, false],  // GICT Ground -> University Centre
      [2, 8, 90, false],   // GICT Ground -> Prayas Shala
      [6, 8, 98, false],   // University Centre -> Prayas Shala
      [6, 14, 145, false], // University Centre -> Main Gate
      [4, 14, 124, false], // SAS Ground -> Main Gate
      [4, 9, 76, false],   // SAS Ground -> AMSOM Ground
      [9, 10, 26, true],   // AMSOM Ground -> AMSOM 2F
      [1, 12, 46, false],  // Central Quad -> Robotics Courtyard
      [12, 4, 88, false],  // Robotics Courtyard -> SAS Ground
      [12, 7, 62, true],   // Robotics Courtyard -> Central Library 1F
      [1, 7, 70, true],    // Central Quad -> Central Library 1F
      [7, 11, 120, false], // Library -> Sports Complex
      [2, 11, 152, false], // GICT Ground -> Sports Complex
      [12, 13, 80, true],  // Robotics Courtyard -> Wellness & Support 1F
      [7, 13, 76, false],  // Library 1F -> Wellness 1F (level corridor)
      [9, 12, 95, false]   // AMSOM Ground -> Robotics Courtyard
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
