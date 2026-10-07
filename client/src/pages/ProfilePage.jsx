import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { Link } from 'react-router-dom';
import Button from '../components/Button';
import FormInput from '../components/FormInput';

export default function ProfilePage() {
  const { user } = useAuth();
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [formData, setFormData] = useState({
    fullName: '',
  });
  const [profilePic, setProfilePic] = useState(null);
  const [picPreview, setPicPreview] = useState(null);

  // Initialize form data when user is loaded
  useEffect(() => {
    if (user) {
      setFormData({
        fullName: user.fullName || '',
      });
      setProfilePic(user.profilePic || null);
      setPicPreview(user.profilePic || null);
    }
  }, [user]);

  if (!user) {
    return (
      <div className="empty-state">
        <h3>No user profile found</h3>
        <p>Please log in to view your profile.</p>
      </div>
    );
  }

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setProfilePic(file);
      const reader = new FileReader();
      reader.onloadend = () => {
        setPicPreview(reader.result);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSave = async () => {
    setLoading(true);
    setErrors({});
    try {
      // In a real scenario, we would use FormData to upload the file
      const data = new FormData();
      data.append('fullName', formData.fullName);
      if (profilePic) {
        data.append('profilePic', profilePic);
      }

      console.log('Saving profile data...', { ...formData, profilePic });
      await new Promise(resolve => setTimeout(resolve, 1000)); // Simulate network delay

      setIsEditing(false);
    } catch (err) {
      setErrors({ general: 'Failed to update profile. Please try again.' });
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    setIsEditing(false);
    setFormData({
      fullName: user.fullName || '',
    });
    setProfilePic(user.profilePic || null);
    setPicPreview(user.profilePic || null);
    setErrors({});
  };

  const getRoleLinks = () => {
    const links = [];
    if (user.role === 'student') {
      links.push(
        { label: 'My Schedule', path: '/my-schedule' },
        { label: 'Wallet', path: '/wallet' },
        { label: 'Academic History', path: '/academic-history' },
        { label: 'Graduation Plan', path: '/graduation' },
        { label: 'Course Catalogue', path: '/catalogue' },
        { label: 'Student Directory', path: '/students' },
      );
    } else if (user.role === 'advisor') {
      links.push(
        { label: 'Advising Workbench', path: '/advising' },
        { label: 'Student Directory', path: '/students' },
        { label: 'Course Catalogue', path: '/catalogue' },
      );
    } else if (user.role === 'coordinator') {
      links.push(
        { label: 'Coordinator Dashboard', path: '/dashboard' },
        { label: 'Student Directory', path: '/students' },
        { label: 'Requests', path: '/requests' },
        { label: 'Course Catalogue', path: '/catalogue' },
      );
    } else if (user.role === 'admin') {
      links.push(
        { label: 'Terms & Courses', path: '/catalogue' },
        { label: 'Offering Manager', path: '/offerings' },
        { label: 'Student Directory', path: '/students' },
      );
    }
    return links;
  };

  const roleLinks = getRoleLinks();

  return (
    <div className="profile-container">
      <div className="profile-hero">
        <div className="hero-content">
          <div className="avatar-container">
            <div className="profile-avatar">
              {picPreview ? (
                <img src={picPreview} alt="Profile" className="avatar-img" />
              ) : (
                user.fullName?.charAt(0).toUpperCase()
              )}
            </div>
            {isEditing && (
              <label className="upload-overlay">
                <span className="upload-icon">📷</span>
                <input type="file" accept="image/*" onChange={handleFileChange} />
              </label>
            )}
          </div>
          <div className="hero-text">
            <h1>{user.fullName}</h1>
            <div className="hero-meta">
              <span className="role-badge">{user.role}</span>
              <span className="email-text">{user.email}</span>
            </div>
          </div>
          <div className="hero-actions">
            {!isEditing ? (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setIsEditing(true)}
                className="edit-btn"
              >
                Edit Profile
              </Button>
            ) : (
              <div className="edit-actions">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleCancel}
                  className="cancel-btn"
                >
                  Cancel
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  onClick={handleSave}
                  loading={loading}
                  className="save-btn"
                >
                  Save Changes
                </Button>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="profile-layout">
        <div className="profile-main">
          <div className="profile-card">
            <h3>Personal Information</h3>
            <div className="info-grid">
              {isEditing ? (
                <>
                  <FormInput
                    label="Full Name"
                    name="fullName"
                    value={formData.fullName}
                    onChange={handleInputChange}
                    error={errors.fullName}
                  />
                  <div className="info-item read-only">
                    <span className="label">GUC Email</span>
                    <span className="value">{user.email}</span>
                    <span className="lock-badge">Locked</span>
                  </div>
                  <div className="info-item read-only">
                    <span className="label">System Role</span>
                    <span className="value">{user.role}</span>
                    <span className="lock-badge">Locked</span>
                  </div>
                </>
              ) : (
                <>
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
                </>
              )}
            </div>
            {errors.general && <div className="form-error">{errors.general}</div>}
          </div>

          {user.role === 'student' && (
            <div className="profile-card">
              <h3>Academic Record</h3>
              <div className="info-grid">
                <div className="info-item read-only">
                  <span className="label">Student ID</span>
                  <span className="value">{user.studentId || 'N/A'}</span>
                  <span className="lock-badge">Locked</span>
                </div>
                <div className="info-item read-only">
                  <span className="label">Student Type</span>
                  <span className="value">{user.studentType || 'N/A'}</span>
                  <span className="lock-badge">Locked</span>
                </div>
                <div className="info-item read-only">
                  <span className="label">Major</span>
                  <span className="value">{user.major || 'N/A'}</span>
                  <span className="lock-badge">Locked</span>
                </div>
                <div className="info-item read-only">
                  <span className="label">Current Semester</span>
                  <span className="value">{user.currentSemester || 'N/A'}</span>
                  <span className="lock-badge">Locked</span>
                </div>
                <div className="info-item read-only">
                  <span className="label">Academic Standing</span>
                  <span className="value">{user.academicStanding || 'N/A'}</span>
                  <span className="lock-badge">Locked</span>
                </div>
                <div className="info-item read-only">
                  <span className="label">Assigned Advisor</span>
                  <span className="value">{user.advisor?.fullName || 'Not assigned'}</span>
                  <span className="lock-badge">Locked</span>
                </div>
                {user.advisor?.email && (
                  <div className="info-item read-only">
                    <span className="label">Advisor Email</span>
                    <span className="value">{user.advisor.email}</span>
                    <span className="lock-badge">Locked</span>
                  </div>
                )}
                <div className="info-item read-only">
                  <span className="label">Schedule Status</span>
                  <span className="value">{user.scheduleStatus || 'Pending'}</span>
                  <span className="lock-badge">Locked</span>
                </div>
              </div>
            </div>
          )}

          {['advisor', 'coordinator', 'admin'].includes(user.role) && (
            <div className="profile-card">
              <h3>Professional Details</h3>
              <div className="info-grid">
                <div className="info-item read-only">
                  <span className="label">Employee ID</span>
                  <span className="value">{user.employeeId || 'N/A'}</span>
                  <span className="lock-badge">Locked</span>
                </div>
                <div className="info-item read-only">
                  <span className="label">Department</span>
                  <span className="value">{user.department || 'Administration'}</span>
                  <span className="lock-badge">Locked</span>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="profile-sidebar">
          <div className="nav-card">
            <h3>Quick Access</h3>
            <div className="nav-links">
              {roleLinks.map((link, index) => (
                <Link key={index} to={link.path} className="nav-item">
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
          background: var(--color-surface);
          padding: 2.5rem;
          border-radius: 20px;
          box-shadow: 0 4px 20px rgba(0,0,0,0.06);
          border: 1px solid var(--color-border);
          margin-bottom: 2rem;
        }

        .hero-content {
          display: flex;
          align-items: center;
          gap: 2rem;
        }

        .avatar-container {
          position: relative;
          width: 100px;
          height: 100px;
        }

        .profile-avatar {
          width: 100%;
          height: 100%;
          background: linear-gradient(135deg, var(--primary-color, var(--color-primary)), var(--color-primary-hover));
          color: white;
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 2.5rem;
          font-weight: bold;
          box-shadow: 0 6px 15px rgba(15,118,110,0.3);
          overflow: hidden;
        }

        .avatar-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
        }

        .upload-overlay {
          position: absolute;
          top: 0;
          left: 0;
          width: 100%;
          height: 100%;
          background: rgba(0,0,0,0.4);
          border-radius: 50%;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: background 0.2s;
          color: white;
          font-size: 1.5rem;
        }

        .upload-overlay:hover {
          background: rgba(0,0,0,0.6);
        }

        .upload-overlay input {
          display: none;
        }

        .hero-text {
          flex: 1;
        }

        .hero-text h1 {
          margin: 0;
          font-size: 2rem;
          color: var(--color-text);
        }

        .hero-meta {
          display: flex;
          align-items: center;
          gap: 1rem;
          margin-top: 0.5rem;
        }

        .role-badge {
          padding: 4px 12px;
          background: var(--color-border);
          color: var(--color-text);
          border-radius: 20px;
          font-size: 0.8rem;
          font-weight: 600;
          text-transform: capitalize;
        }

        .email-text {
          color: var(--color-text-muted);
          font-size: 0.9rem;
        }

        .hero-actions {
          display: flex;
          gap: 0.5rem;
        }

        .edit-actions {
          display: flex;
          gap: 0.5rem;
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
          background: var(--color-surface);
          padding: 1.75rem;
          border-radius: 16px;
          border: 1px solid var(--color-border);
          box-shadow: 0 2px 10px rgba(0,0,0,0.03);
        }

        .profile-card h3 {
          margin: 0 0 1.5rem 0;
          font-size: 1.2rem;
          color: var(--color-text);
          display: flex;
          align-items: center;
          gap: 0.5rem;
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
          position: relative;
        }

        .info-item.read-only {
          background: var(--color-surface-muted);
          border: 1px dashed var(--color-border);
        }

        .info-item:hover {
          background: var(--color-surface-muted);
        }

        .info-item .label {
          color: var(--color-text-muted);
          font-size: 0.8rem;
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .info-item .value {
          color: var(--color-text);
          font-weight: 600;
          font-size: 1rem;
        }

        .lock-badge {
          position: absolute;
          top: 0.5rem;
          right: 0.5rem;
          font-size: 0.6rem;
          background: var(--color-border);
          color: var(--color-border-strong);
          padding: 2px 6px;
          border-radius: 4px;
          text-transform: uppercase;
          font-weight: bold;
        }

        .form-error {
          margin-top: 1rem;
          color: var(--color-danger);
          font-size: 0.9rem;
          text-align: center;
        }

        .nav-card {
          background: var(--color-surface);
          padding: 1.5rem;
          border-radius: 16px;
          border: 1px solid var(--color-border);
          box-shadow: 0 4px 12px rgba(0,0,0,0.05);
          position: sticky;
          top: 2rem;
        }

        .nav-card h3 {
          margin: 0 0 1.25rem 0;
          font-size: 1.1rem;
          color: var(--color-text);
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
          color: var(--color-text-muted);
          background: var(--color-surface-muted);
          border-radius: 10px;
          transition: all 0.2s ease;
          font-size: 0.9rem;
          font-weight: 500;
        }

        .nav-item:hover {
          background: var(--primary-color, var(--color-primary));
          color: white;
          transform: translateX(5px);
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
    </div>
  );
}
