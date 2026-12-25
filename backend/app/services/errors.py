class NotFoundError(Exception):
    """Requested domain object does not exist."""


class DomainError(Exception):
    """Request is valid JSON but not allowed in the current domain state."""
