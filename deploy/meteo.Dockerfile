FROM python:3.12-slim-bookworm
WORKDIR /srv
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 libeccodes0 && rm -rf /var/lib/apt/lists/*
COPY scripts/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt && pip check
COPY scripts/*.py ./
ENV PYTHONDONTWRITEBYTECODE=1 PYART_QUIET=1 HOME=/tmp
USER 10001:10001
RUN python -c "import fastapi, uvicorn, cfgrib, eccodes, pyart, xgrads, nmc_met_io.read_satellite"
CMD ["python", "-m", "uvicorn", "meteo_service:app", "--host", "0.0.0.0", "--port", "8765", "--no-access-log"]
