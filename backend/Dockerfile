# EduOS backend: the same image runs on a laptop (through docker-compose)
# and on the live servers.
FROM python:3.13-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1

WORKDIR /app

COPY requirements.txt .
RUN pip install --retries 10 --timeout 60 -r requirements.txt

COPY . .

# Static files for the admin panel, served by WhiteNoise.
RUN DJANGO_DEBUG=true python manage.py collectstatic --noinput -v 0

# Never run as root.
RUN useradd --create-home --uid 10001 eduos && chown -R eduos /app
USER eduos

EXPOSE 8000
CMD ["gunicorn", "config.wsgi:application", "--bind", "0.0.0.0:8000", "--workers", "3", "--access-logfile", "-"]
