from backend.utils.intent_router import classify_query, route_model_and_prompt

def test_classifier():
    test_cases = {
        # 1. Casual / Math / Conversational
        "2+6": "general",
        "what is 6+2": "general",
        "hi there": "general",
        "hello!": "general",
        
        # 2. Out of Domain
        "how to cook pasta": "out_of_domain",
        "who is Alexander the Great?": "out_of_domain",
        
        # 3. Technical - Frontend
        "create a react component with a form": "frontend",
        "write css flexbox styling for standard centered container": "frontend",
        
        # 4. Technical - Database
        "write postgres sql query to get user details and joins": "database",
        "create pgvector hnsw index for embedding search": "database",
        
        # 5. Technical - DevOps
        "write gitlab-ci pipeline for spring boot deployment": "devops",
        "microk8s kubectl deployment manifest for nginx": "devops",
        
        # 6. Technical - QA
        "write selenium webdriver test script in java for login page": "qa",
        "how to assert values in postman collections using testng": "qa",
        
        # 7. Technical - Backend
        "create standard spring boot controller with rest mapping": "backend",
        "fastapi path operation function dependency injection": "backend"
    }

    print("--- RUNNING CLASSIFIER TEST SUITE ---")
    all_passed = True
    for query, expected_role in test_cases.items():
        predicted_role = classify_query(query)
        passed = (predicted_role == expected_role)
        status = "PASSED" if passed else "FAILED"
        if not passed:
            all_passed = False
        print(f"[{status}] Query: '{query}' -> Expected: '{expected_role}', Predicted: '{predicted_role}'")
    
    print("\n--- RUNNING MODEL & PROMPT ROUTER TEST ---")
    model, system_prompt, routing_msg = route_model_and_prompt("2+6", "deepseek-r1:14b")
    print(f"Query: '2+6', Requested: 'deepseek-r1:14b' -> Shifted To: '{model}'")
    print(f"Routing Message: '{routing_msg.strip()}'")
    print(f"System Prompt Length: {len(system_prompt)} characters")
    
    # Check that global stay-in-role constraints are bypassed in casual mode
    casual_bypassed = "STAY IN ROLE" not in system_prompt
    print(f"Strict stay-in-role guardrail bypassed successfully: {casual_bypassed}")
    
    if all_passed and casual_bypassed:
        print("\n🎉 ALL TESTS PASSED FLAWLESSLY!")
    else:
        print("\n❌ SOME TESTS FAILED. PLEASE DEBUG.")

if __name__ == "__main__":
    test_classifier()
