from pathlib import Path

from openapi_core import OpenAPI
from openapi_core.contrib.requests import RequestsOpenAPIRequest, RequestsOpenAPIResponse

from .config import BASE_URL

API = OpenAPI.from_file_path(str(Path(__file__).parents[2] / "openapi.yaml"))


def validate_response(response, validate_request=True):
    if validate_request:
        API.validate_request(RequestsOpenAPIRequest(response.request))
    API.validate_response(
        RequestsOpenAPIRequest(response.request),
        RequestsOpenAPIResponse(response),
    )
    return response


def call(session, method, path, **kwargs):
    check_request = kwargs.pop("validate_request", True)
    response = session.request(method, f"{BASE_URL}{path}", timeout=kwargs.pop("timeout", 5), **kwargs)
    validate_response(response, validate_request=check_request)
    return response
