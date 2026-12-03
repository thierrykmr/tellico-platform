from pathlib import Path
from tellico_data.contracts import load_contract, pseudonymize_record

CONTRACTS_ROOT = Path(__file__).resolve().parents[2] / "tellico-contracts" / "contracts"


def test_load_user_contract_extracts_pii_fields() -> None:
    contract = load_contract(CONTRACTS_ROOT / "user.registered.v1.yaml")

    assert contract.contract_id == "tellico.user.registered.v1"
    assert contract.topic == "tellico.users.v1"
    assert set(contract.pii_fields) == {
        "email",
        "firstName",
        "lastName",
        "phone",
        "location",
    }


def test_pseudonymize_record_hashes_only_pii_fields() -> None:
    contract = load_contract(CONTRACTS_ROOT / "user.registered.v1.yaml")
    raw_user = {
        "userId": 42,
        "email": "ada@tellicoo.com",
        "firstName": "Ada",
        "lastName": "Lovelace",
        "phone": "+33600000000",
        "location": "Paris",
        "role": "user",
    }

    sanitized = pseudonymize_record(raw_user, contract.pii_fields, salt="test-salt")

    assert sanitized["userId"] == 42
    assert sanitized["role"] == "user"
    assert sanitized["email"] != "ada@tellicoo.com"
    assert len(sanitized["email"]) == 64
    assert sanitized["firstName"] != "Ada"
