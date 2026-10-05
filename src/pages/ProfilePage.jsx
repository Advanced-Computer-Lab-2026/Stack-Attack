import { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { Link } from 'react-router-dom';
import Button from '../components/Button';

export default function ProfilePage() {
  const { user } = useAuth();
  const [isEditing, setIsEditing] = useState(false);

  if (!user) {
    return (
      <div className="empty-state">
        <h3>No user profile found</h3>
        <p>Please log in to view your profile.</p>
      </div>
    );
  }

  // Define navigation links based on role
  const getRoleLinks = () => {
    const links = [];
    if (user.role === 'student') {
      links.push(
        { label: 'My Schedule', path: '/my-schedule', icon: '📅' },
        { label: 'Wallet', path: '/wallet', icon: '💰' },
        { label: 'Academic History', path: '/academic-history', icon: '📜' },
        { label: 'Graduation Plan', path: '/graduation', icon: '🎓' },
        { label: 'Course Catalogue', path: '/catalogue', icon: '📚' },
        { label: 'Student Directory', path: '/students', icon: '👥' },
      );
    } else if (user.role === 'advisor') {
      links.push(
        { label: 'Advising Workbench', path: '/advising', icon: '🛠️' },
        { label: 'Student Directory', path: '/students', icon: '👥' },
        { label: 'Course Catalogue', path: '/catalogue', icon: '📚' },
      );
    } else if (user.role === 'coordinator') {
      links.push(
        { label: 'Coordinator Dashboard', path: '/dashboard', icon: '📊' },
        { label: 'Student Directory', path: '/students', icon: '👥' },
        { label: 'Requests', path: '/requests', icon: '📨' },
        { label: 'Course Catalogue', path: '/catalogue', icon: '📚' },
      );
    } else if (user.role === 'admin') {
      links.push(
        { label: 'Terms & Courses', path: '/catalogue', icon: '📚' },
        { label: 'Offering Manager', path: '/offerings', icon: '⚙️' },
        { label: 'Student Directory', path: '/students', icon: '👥' },
      );
    }
    return links;
  };

  const roleLinks = getRoleLinks();

  return (
    <div className="profile-container">
      {/* Top Section: Identity & Quick Actions */}
      <div className="profile-hero">
        <div className="hero-content">
          <div className="profile-avatar">
            {user.fullName.charAt(0).toUpperCase()}
          </div>
          <div className="hero-text">
            <h1>{user.fullName}</h1>
            <div className="hero-meta">
              <span className="role-badge">{user.role}</span>
              <span className="email-text">{user.email}</span>
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setIsEditing(!isEditing)}
            className="edit-btn"
          >
            {isEditing ? 'Save Changes' : 'Edit Profile'}
          </Button>
        </div>
      </div>

      <div className="profile-layout">
        {/* Left Column: Account & Academic Details */}
        <div className="profile-main">
          <div className="profile-card">
            <h3><span className="card-icon">👤</span> Personal Information</h3>
            <div className="info-grid">
              <div className="info-item">
                <span className="label">Full Name</span>
                <span className="value">{user.fullName}</span>
              </div>
              <div className="info-item">
                <span className="label">GUC Email</span>
                <span className="value">{user.email}</span>
              </div>
              <div className="info-item">
                <span className="label">System Role</span>
                <span className="value">{user.role}</span>
              </div>
            </div>
          </div>

          {user.role === 'student' && (
            <div className="profile-card">
              <h3><span className="card-icon">🎓</span> Academic Record</h3>
              <div className="info-grid">
                <div className="info-item">
                  <span className="label">Student ID</span>
                  <span className="value">{user.studentId || 'N/A'}</span>
                </div>
                <div className="info-item">
                  <span className="label">Student Type</span>
                  <span className="value">{user.studentType || 'N/A'}</span>
                </div>
                <div className="info-item">
                  <span className="label">Major</span>
                  <span className="value">{user.major || 'N/A'}</span>
                </div>
                <div className="info-item">
                  <span className="label">Current Semester</span>
                  <span className="value">{user.currentSemester || 'N/A'}</span>
                </div>
                <div className="info-item">
                  <span className="label">Academic Standing</span>
                  <span className="value">{user.academicStanding || 'N/A'}</span>
                </div>
                <div className="info-item">
                  <span className="label">Assigned Advisor</span>
                  <span className="value">{user.advisor?.fullName || 'Not assigned'}</span>
                </div>
                {user.advisor?.email && (
                  <div className="info-item">
                    <span className="label">Advisor Email</span>
                    <span className="value">{user.advisor.email}</span>
                  </div>
                )}
                <div className="info-item">
                  <span className="label">Schedule Status</span>
                  <span className="value">{user.scheduleStatus || 'Pending'}</span>
                </div>
              </div>
            </div>
          )}

          {['advisor', 'coordinator', 'admin'].includes(user.role) && (
            <div className="profile-card">
              <h3><span className="card-icon">💼</span> Professional Details</h3>
              <div className="info-grid">
                <div className="info-item">
                  <span className="label">Employee ID</span>
                  <span className="value">{user.employeeId || 'N/A'}</span>
                </div>
                <div className="info-item">
                  <span className="label">Department</span>
                  <span className="value">{user.department || 'Administration'}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Quick Navigation Hub */}
        <div className="profile-sidebar">
          <div className="nav-card">
            <h3><span className="card-icon">🚀</span> Quick Access</h3>
            <div className="nav-links">
              {roleLinks.map((link, index) => (
                <Link key={index} to={link.path} className="nav-item">
                  <span className="nav-icon">{link.icon}</span>
                  <span className="nav-label">{link.label}</span>
                  <span className="nav-arrow">→</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>

      <style>{`
        .profile-container {
          max-width: 1100px;
          margin: 0 auto;
          padding: 1rem 0;
          animation: fadeIn 0.4s ease;
        }

        @keyframes fadeIn {
          from { opacity: 0; transform: translateY(10px); }
          to { opacity: 1; transform: translateY(0); }
        }

        .profile-hero {
          background: white;
          padding: 2.5rem;
          border-radius: 20px;
          box-shadow: 0 4px 20px rgba(0,0,0,0.06);
          border: 1px solid #eee;
          margin-bottom: 2rem;
        }

        .hero-content {
          display: flex;
          align-items: center;
          gap: 2rem;
        }

        .profile-avatar {
          width: 100px;
          height: 100px;
          background: linear-gradient(135deg, var(--primary-color, #007bff), #0056b3);
          color: white;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 2.5rem;
          font-weight: bold;
          box-shadow: 0 6px 15px rgba(0,123,255,0.3);
          flex-shrink: 0;
        }

        .hero-text {
          flex: 1;
        }

        .hero-text h1 {
          margin: 0;
          font-size: 2rem;
          color: #333;
        }

        .hero-meta {
          display: flex;
          align-items: center;
          gap: 1rem;
          margin-top: 0.5rem;
        }

        .role-badge {
          padding: 4px 12px;
          background: #e9ecef;
          color: #495057;
          border-radius: 20px;
          font-size: 0.8rem;
          font-weight: 600;
          text-transform: capitalize;
        }

        .email-text {
          color: #888;
          font-size: 0.9rem;
        }

        .edit-btn {
          border-radius: 8px;
        }

        .profile-layout {
          display: grid;
          grid-template-columns: 1fr 320px;
          gap: 2rem;
        }

        .profile-main {
          display: flex;
          flex-direction: column;
          gap: 1.5rem;
        }

        .profile-card {
          background: white;
          padding: 1.75rem;
          border-radius: 16px;
          border: 1px solid #eee;
          box-shadow: 0 2px 10px rgba(0,0,0,0.03);
        }

        .profile-card h3 {
          margin: 0 0 1.5rem 0;
          font-size: 1.2rem;
          color: #444;
          display: flex;
          align-items: center;
          gap: 0.5rem;
        }

        .card-icon {
          font-size: 1.2rem;
        }

        .info-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
          gap: 1.25rem;
        }

        .info-item {
          display: flex;
          flex-direction: column;
          gap: 0.25rem;
          padding: 0.75rem;
          border-radius: 8px;
          transition: background 0.2s;
        }

        .info-item:hover {
          background: #fcfcfc;
        }

        .info-item .label {
          color: #999;
          font-size: 0.8rem;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .info-item .value {
          color: #333;
          font-weight: 600;
          font-size: 1rem;
        }

        .nav-card {
          background: white;
          padding: 1.5rem;
          border-radius: 16px;
          border: 1px solid #eee;
          box-shadow: 0 4px 12px rgba(0,0,0,0.05);
          position: sticky;
          top: 2rem;
        }

        .nav-card h3 {
          margin: 0 0 1.25rem 0;
          font-size: 1.1rem;
          color: #444;
          display: flex;
          align-items: center;
          gap: 0.5rem;
        }

        .nav-links {
          display: flex;
          flex-direction: column;
          gap: 0.5rem;
        }

        .nav-item {
          display: flex;
          align-items: center;
          padding: 0.75rem 1rem;
          text-decoration: none;
          color: #555;
          background: #f8f9fa;
          border-radius: 10px;
          transition: all 0.2s ease;
          font-size: 0.9rem;
          font-weight: 500;
        }

        .nav-item:hover {
          background: var(--primary-color, #007bff);
          color: white;
          transform: translateX(5px);
        }

        .nav-icon {
          margin-right: 0.75rem;
          font-size: 1.1rem;
        }

        .nav-label {
          flex: 1;
        }

        .nav-arrow {
          font-size: 0.8rem;
          opacity: 0.5;
        }

        @media (max-width: 900px) {
          .profile-layout {
            grid-template-columns: 1fr;
          }
          .profile-sidebar {
            order: -1;
          }
          .nav-card {
            position: static;
          }
        }

        @media (max-width: 600px) {
          .hero-content {
            flex-direction: column;
            text-align: center;
          }
          .hero-meta {
            justify-content: center;
          }
          .edit-btn {
            margin-top: 1rem;
          }
        }
      `}</style>
    </main>
  );
}
