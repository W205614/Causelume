FROM robustadev/holmes:0.49.0@sha256:e17b24d30afb70d1808fd1c03a6c2520b6e91d3cabde25e88872ccedada5f7e2

LABEL org.opencontainers.image.source="https://github.com/W205614/Causelume"

RUN apk add --no-cache --upgrade busybox=1.37.0-r32 busybox-binsh=1.37.0-r32 ssl_client=1.37.0-r32 \
    libcrypto3=3.5.10-r0 libssl3=3.5.10-r0 sqlite-libs=3.54.1-r0

RUN --mount=type=bind,source=deployment/holmes/requirements.lock,target=/tmp/requirements.lock,ro \
    wget -q -O /tmp/causelume-build-pip.whl https://files.pythonhosted.org/packages/81/58/267b69da183283de67d6f1567dca30b7725f556a5a96451a096e426097e4/pip-26.3.1-py3-none-any.whl && \
    echo '5a08f47025d7d2502ca1434017098ba9ad26ab253cbfde8065aa4accc0d22afb  /tmp/causelume-build-pip.whl' | sha256sum -c - && \
    PYTHONPATH=/tmp/causelume-build-pip.whl /venv/bin/python -m pip --disable-pip-version-check \
        install --no-cache-dir --only-binary=:all: --require-hashes --no-deps --index-url https://pypi.org/simple -r /tmp/requirements.lock && \
    PYTHONPATH=/tmp/causelume-build-pip.whl /venv/bin/python -m pip --disable-pip-version-check check && \
    rm /tmp/causelume-build-pip.whl

COPY deployment/holmes/read_frozen.py /opt/causelume/read_frozen.py
COPY LICENSE THIRD_PARTY_NOTICES.md deployment/licenses/SOURCES.md /usr/share/causelume/licenses/
