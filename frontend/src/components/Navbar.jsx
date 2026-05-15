import { NavLink } from 'react-router-dom';
import { Plane, Map, BarChart3, Search } from 'lucide-react';
import './Navbar.css';

export default function Navbar() {
    return (
        <nav className="navbar">
            <div className="navbar-brand">
                <div className="navbar-logo">
                    <Plane size={24} />
                </div>
                <span className="navbar-title">Aviation Reliability Intelligence</span>
            </div>

            <div className="navbar-links">
                <NavLink
                    to="/"
                    className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                >
                    <Search size={18} />
                    <span>Dashboard</span>
                </NavLink>

                <NavLink
                    to="/map"
                    className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                >
                    <Map size={18} />
                    <span>Live Map</span>
                </NavLink>

                <NavLink
                    to="/analytics"
                    className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
                >
                    <BarChart3 size={18} />
                    <span>Analytics</span>
                </NavLink>
            </div>
        </nav>
    );
}
