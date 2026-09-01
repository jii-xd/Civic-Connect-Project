import { Navigate, Route, Routes } from 'react-router-dom';

import ProtectedRoute from './components/ProtectedRoute';
import CitizenLayout from './components/layout/CitizenLayout';
import StaffLayout from './components/layout/StaffLayout';

import ComplaintDetail from './pages/ComplaintDetail';
import Home from './pages/Home';
import Login from './pages/Login';
import MyComplaints from './pages/MyComplaints';
import Nearby from './pages/Nearby';
import NotFound from './pages/NotFound';
import Notifications from './pages/Notifications';
import Profile from './pages/Profile';
import Register from './pages/Register';
import Report from './pages/Report';

import OfficerComplaintDetail from './pages/officer/OfficerComplaintDetail';
import OfficerComplaints from './pages/officer/OfficerComplaints';
import OfficerDashboard from './pages/officer/OfficerDashboard';
import OfficerLogin from './pages/officer/OfficerLogin';
import OfficerMap from './pages/officer/OfficerMap';

import AdminComplaints from './pages/admin/AdminComplaints';
import AdminDashboard from './pages/admin/AdminDashboard';
import AdminDepartments from './pages/admin/AdminDepartments';
import AdminUsers from './pages/admin/AdminUsers';

import { ROLES } from './utils/constants';

const STAFF = [ROLES.OFFICER, ROLES.ADMIN];

export default function App() {
  return (
    <Routes>
      {/* ------------------------------------------------------------ public */}
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/officer/login" element={<OfficerLogin />} />

      {/* ----------------------------------------------------------- citizen */}
      <Route element={<ProtectedRoute roles={[ROLES.CITIZEN, ROLES.OFFICER, ROLES.ADMIN]} />}>
        <Route element={<CitizenLayout />}>
          <Route path="/home" element={<Home />} />
          <Route path="/report" element={<Report />} />
          <Route path="/nearby" element={<Nearby />} />
          <Route path="/complaints/:id" element={<ComplaintDetail />} />
          <Route path="/my-complaints" element={<MyComplaints />} />
          <Route path="/notifications" element={<Notifications />} />
          <Route path="/profile" element={<Profile />} />
        </Route>
      </Route>

      {/* ----------------------------------------------------------- officer */}
      <Route element={<ProtectedRoute roles={STAFF} />}>
        <Route element={<StaffLayout />}>
          <Route path="/officer/dashboard" element={<OfficerDashboard />} />
          <Route path="/officer/complaints" element={<OfficerComplaints />} />
          <Route path="/officer/complaints/:id" element={<OfficerComplaintDetail />} />
          <Route path="/officer/map" element={<OfficerMap />} />
        </Route>
      </Route>

      {/* ------------------------------------------------------------- admin */}
      <Route element={<ProtectedRoute roles={[ROLES.ADMIN]} />}>
        <Route element={<StaffLayout />}>
          <Route path="/admin/dashboard" element={<AdminDashboard />} />
          <Route path="/admin/complaints" element={<AdminComplaints />} />
          <Route path="/admin/complaints/:id" element={<OfficerComplaintDetail />} />
          <Route path="/admin/users" element={<AdminUsers />} />
          <Route path="/admin/departments" element={<AdminDepartments />} />
        </Route>
      </Route>

      {/* --------------------------------------------------------- redirects */}
      <Route path="/" element={<Navigate to="/home" replace />} />
      <Route path="/officer" element={<Navigate to="/officer/dashboard" replace />} />
      <Route path="/admin" element={<Navigate to="/admin/dashboard" replace />} />
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
