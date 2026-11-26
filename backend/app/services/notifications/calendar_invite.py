"""RFC 5545 iCalendar (.ics) Invite Generator"""
from datetime import datetime
from icalendar import Calendar, Event
from backend.app.db.models.appointments import Appointment


def generate_ics_calendar(appointment: Appointment, clinic_name: str, doctor_name: str, service_name: str) -> bytes:
    """Generates RFC 5545 valid .ics calendar invite with minimal sensitive patient details."""
    cal = Calendar()
    cal.add("prodid", "-//Team ASTRIX//ASTRIX Relay Appointment System//EN")
    cal.add("version", "2.0")
    cal.add("calscale", "GREGORIAN")
    cal.add("method", "REQUEST")

    event = Event()
    event.add("uid", f"astrix-{appointment.public_id}@astrixrelay.com")
    event.add("summary", f"{service_name} with {doctor_name} at {clinic_name}")
    event.add("description", f"Your medical appointment is confirmed. Reference: {appointment.public_id}")
    event.add("dtstart", appointment.start_time)
    event.add("dtend", appointment.end_time)
    event.add("dtstamp", datetime.now())
    event.add("status", "CONFIRMED")
    event.add("sequence", 0)

    cal.add_component(event)
    return cal.to_ical()
