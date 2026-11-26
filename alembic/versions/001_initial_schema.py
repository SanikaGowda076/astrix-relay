"""Initial ASTRIX Relay schema migrations with GiST exclusion support

Revision ID: 001_initial_schema
Revises: 
Create Date: 2026-11-24 16:00:00.000000

"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa

revision: str = '001_initial_schema'
down_revision: Union[str, None] = None
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Check dialect
    bind = op.get_bind()
    is_postgres = bind.dialect.name == "postgresql"

    if is_postgres:
        # Enable btree_gist extension for PostgreSQL GiST exclusion constraints
        op.execute("CREATE EXTENSION IF NOT EXISTS btree_gist;")

    # Clinics table
    op.create_table(
        'clinics',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('slug', sa.String(64), nullable=False, unique=True),
        sa.Column('name', sa.String(255), nullable=False),
        sa.Column('timezone', sa.String(64), nullable=False),
        sa.Column('contact_email', sa.String(255), nullable=False),
        sa.Column('contact_phone', sa.String(32), nullable=False),
        sa.Column('address', sa.Text(), nullable=True),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default='1'),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    )

    # Doctors table
    op.create_table(
        'doctors',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('clinic_id', sa.String(36), sa.ForeignKey('clinics.id', ondelete='CASCADE'), nullable=False),
        sa.Column('public_id', sa.String(64), nullable=False, unique=True),
        sa.Column('name', sa.String(255), nullable=False),
        sa.Column('specialization', sa.String(255), nullable=False),
        sa.Column('bio', sa.Text(), nullable=True),
        sa.Column('languages', sa.String(255), server_default='en,hi'),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default='1'),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    )

    # Services table
    op.create_table(
        'services',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('clinic_id', sa.String(36), sa.ForeignKey('clinics.id', ondelete='CASCADE'), nullable=False),
        sa.Column('public_id', sa.String(64), nullable=False, unique=True),
        sa.Column('name', sa.String(255), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('duration_minutes', sa.Integer(), nullable=False, server_default='30'),
        sa.Column('buffer_before_minutes', sa.Integer(), nullable=False, server_default='5'),
        sa.Column('buffer_after_minutes', sa.Integer(), nullable=False, server_default='5'),
        sa.Column('price_minor', sa.Integer(), nullable=False, server_default='50000'),
        sa.Column('currency', sa.String(3), nullable=False, server_default='INR'),
        sa.Column('is_active', sa.Boolean(), nullable=False, server_default='1'),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
    )

    # Reservations table
    op.create_table(
        'reservations',
        sa.Column('id', sa.String(36), primary_key=True),
        sa.Column('clinic_id', sa.String(36), sa.ForeignKey('clinics.id', ondelete='CASCADE'), nullable=False),
        sa.Column('public_id', sa.String(64), nullable=False, unique=True),
        sa.Column('session_id', sa.String(36), nullable=True),
        sa.Column('doctor_id', sa.String(36), sa.ForeignKey('doctors.id', ondelete='CASCADE'), nullable=False),
        sa.Column('service_id', sa.String(36), sa.ForeignKey('services.id', ondelete='CASCADE'), nullable=False),
        sa.Column('resource_id', sa.String(36), nullable=True),
        sa.Column('start_time', sa.DateTime(timezone=True), nullable=False),
        sa.Column('end_time', sa.DateTime(timezone=True), nullable=False),
        sa.Column('buffer_start_time', sa.DateTime(timezone=True), nullable=False),
        sa.Column('buffer_end_time', sa.DateTime(timezone=True), nullable=False),
        sa.Column('status', sa.String(32), nullable=False, server_default='HELD'),
        sa.Column('hold_expires_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('version', sa.Integer(), nullable=False, server_default='1'),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
    )

    if is_postgres:
        # Enforce PostgreSQL GiST exclusion constraint on active reservations
        op.execute("""
            ALTER TABLE reservations
            ADD CONSTRAINT excl_reservations_doctor_active_interval
            EXCLUDE USING gist (
                doctor_id WITH =,
                tsrange(buffer_start_time, buffer_end_time, '[)') WITH &&
            ) WHERE (status IN ('HELD', 'CONFIRMED'));
        """)


def downgrade() -> None:
    op.drop_table('reservations')
    op.drop_table('services')
    op.drop_table('doctors')
    op.drop_table('clinics')
