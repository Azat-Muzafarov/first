#!/usr/bin/env python3

import requests
import json
import sys
import time
from datetime import datetime

class ConvoFlyAPITester:
    def __init__(self, base_url="https://convofly.preview.emergentagent.com/api"):
        self.base_url = base_url
        self.token = None
        self.user = None
        self.tests_run = 0
        self.tests_passed = 0
        self.test_users = []
        self.test_chats = []

    def log(self, message):
        print(f"[{datetime.now().strftime('%H:%M:%S')}] {message}")

    def run_test(self, name, method, endpoint, expected_status, data=None, params=None):
        """Run a single API test"""
        url = f"{self.base_url}/{endpoint}"
        headers = {'Content-Type': 'application/json'}
        if self.token:
            headers['Authorization'] = f'Bearer {self.token}'

        self.tests_run += 1
        self.log(f"🔍 Testing {name}...")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=headers, params=params)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=headers, params=params)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=headers)
            elif method == 'DELETE':
                response = requests.delete(url, headers=headers)

            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                self.log(f"✅ {name} - Status: {response.status_code}")
                try:
                    return success, response.json()
                except:
                    return success, response.text
            else:
                self.log(f"❌ {name} - Expected {expected_status}, got {response.status_code}")
                try:
                    self.log(f"   Response: {response.json()}")
                except:
                    self.log(f"   Response: {response.text}")
                return False, {}

        except Exception as e:
            self.log(f"❌ {name} - Error: {str(e)}")
            return False, {}

    def test_auth_flow(self):
        """Test complete authentication flow"""
        self.log("\n=== TESTING AUTHENTICATION FLOW ===")
        
        # Test phone number for authentication
        test_phone = f"+7999{int(time.time()) % 10000:04d}"
        
        # Step 1: Send code
        success, response = self.run_test(
            "Send verification code",
            "POST",
            "auth/send-code",
            200,
            data={"phone": test_phone}
        )
        
        if not success:
            return False
            
        # Verify mock code is returned
        if response.get('mock_code') != '1234':
            self.log("❌ Mock code should be 1234")
            return False
        
        # Step 2: Verify code
        success, response = self.run_test(
            "Verify code and login",
            "POST", 
            "auth/verify-code",
            200,
            data={"phone": test_phone, "code": "1234"}
        )
        
        if not success:
            return False
            
        # Store token and user for subsequent tests
        self.token = response.get('access_token')
        self.user = response.get('user')
        
        if not self.token or not self.user:
            self.log("❌ Missing token or user data in response")
            return False
            
        self.test_users.append(self.user)
        self.log(f"✅ Authenticated as user: {self.user['id']}")
        
        # Step 3: Test invalid code
        success, _ = self.run_test(
            "Verify invalid code",
            "POST",
            "auth/verify-code", 
            400,
            data={"phone": test_phone, "code": "0000"}
        )
        
        # Step 4: Test get current user
        success, response = self.run_test(
            "Get current user",
            "GET",
            "auth/me",
            200
        )
        
        return success

    def test_user_search(self):
        """Test user search functionality"""
        self.log("\n=== TESTING USER SEARCH ===")
        
        # Create a second user for search testing
        test_phone2 = f"+7888{int(time.time()) % 10000:04d}"
        
        # Send code for second user
        success, _ = self.run_test(
            "Send code for second user",
            "POST",
            "auth/send-code",
            200,
            data={"phone": test_phone2}
        )
        
        if not success:
            return False
            
        # Verify code for second user
        success, response = self.run_test(
            "Create second user",
            "POST",
            "auth/verify-code",
            200,
            data={"phone": test_phone2, "code": "1234"}
        )
        
        if success:
            self.test_users.append(response.get('user'))
        
        # Test search by phone number
        success, response = self.run_test(
            "Search users by phone",
            "GET",
            "users/search",
            200,
            params={"phone": test_phone2}
        )
        
        if success and len(response) > 0:
            self.log(f"✅ Found {len(response)} users")
        else:
            self.log("❌ User search returned no results")
            
        return success

    def test_chat_functionality(self):
        """Test chat creation and messaging"""
        self.log("\n=== TESTING CHAT FUNCTIONALITY ===")
        
        if len(self.test_users) < 2:
            self.log("❌ Need at least 2 users for chat testing")
            return False
            
        target_user = self.test_users[1]
        
        # Test get chats (should be empty initially)
        success, response = self.run_test(
            "Get initial chats",
            "GET",
            "chats",
            200
        )
        
        if not success:
            return False
            
        # Test create chat
        success, response = self.run_test(
            "Create new chat",
            "POST",
            "chats",
            200,
            params={"target_user_id": target_user['id']}
        )
        
        if not success:
            return False
            
        chat_id = response.get('id')
        if not chat_id:
            self.log("❌ No chat ID returned")
            return False
            
        self.test_chats.append(response)
        self.log(f"✅ Created chat: {chat_id}")
        
        # Test get messages (should be empty)
        success, response = self.run_test(
            "Get chat messages",
            "GET",
            f"chats/{chat_id}/messages",
            200
        )
        
        if not success:
            return False
            
        # Test send message
        test_message = "Hello from API test!"
        success, response = self.run_test(
            "Send message",
            "POST",
            "messages",
            200,
            data={
                "chat_id": chat_id,
                "content": test_message,
                "message_type": "text"
            }
        )
        
        if not success:
            return False
            
        message_id = response.get('id')
        if not message_id:
            self.log("❌ No message ID returned")
            return False
            
        # Verify message content
        if response.get('content') != test_message:
            self.log("❌ Message content mismatch")
            return False
            
        self.log(f"✅ Sent message: {message_id}")
        
        # Test get messages again (should have 1 message)
        success, response = self.run_test(
            "Get messages after sending",
            "GET",
            f"chats/{chat_id}/messages",
            200
        )
        
        if success and len(response) == 1:
            self.log("✅ Message retrieved successfully")
        else:
            self.log(f"❌ Expected 1 message, got {len(response) if success else 0}")
            
        return success

    def test_call_functionality(self):
        """Test call initiation"""
        self.log("\n=== TESTING CALL FUNCTIONALITY ===")
        
        if len(self.test_users) < 2:
            self.log("❌ Need at least 2 users for call testing")
            return False
            
        target_user = self.test_users[1]
        
        # Test initiate audio call
        success, response = self.run_test(
            "Initiate audio call",
            "POST",
            "calls/initiate",
            200,
            data={
                "target_user_id": target_user['id'],
                "call_type": "audio"
            }
        )
        
        if not success:
            return False
            
        # Test initiate video call
        success, response = self.run_test(
            "Initiate video call",
            "POST",
            "calls/initiate",
            200,
            data={
                "target_user_id": target_user['id'],
                "call_type": "video"
            }
        )
        
        return success

    def test_error_cases(self):
        """Test error handling"""
        self.log("\n=== TESTING ERROR CASES ===")
        
        # Test unauthorized access
        old_token = self.token
        self.token = None
        
        success, _ = self.run_test(
            "Unauthorized access to chats",
            "GET",
            "chats",
            401
        )
        
        # Restore token
        self.token = old_token
        
        # Test invalid token
        self.token = "invalid_token"
        
        success2, _ = self.run_test(
            "Invalid token access",
            "GET",
            "chats",
            401
        )
        
        # Restore valid token
        self.token = old_token
        
        # Test access to non-existent chat
        success3, _ = self.run_test(
            "Access non-existent chat",
            "GET",
            "chats/non-existent-id/messages",
            403
        )
        
        return success and success2 and success3

    def run_all_tests(self):
        """Run all API tests"""
        self.log("🚀 Starting ConvoFly API Tests")
        self.log(f"Testing against: {self.base_url}")
        
        start_time = time.time()
        
        # Run test suites
        auth_success = self.test_auth_flow()
        search_success = self.test_user_search() if auth_success else False
        chat_success = self.test_chat_functionality() if auth_success else False
        call_success = self.test_call_functionality() if auth_success else False
        error_success = self.test_error_cases() if auth_success else False
        
        end_time = time.time()
        
        # Print results
        self.log("\n" + "="*50)
        self.log("📊 TEST RESULTS")
        self.log("="*50)
        self.log(f"Tests run: {self.tests_run}")
        self.log(f"Tests passed: {self.tests_passed}")
        self.log(f"Success rate: {(self.tests_passed/self.tests_run)*100:.1f}%")
        self.log(f"Duration: {end_time-start_time:.2f}s")
        
        if auth_success:
            self.log("✅ Authentication: PASSED")
        else:
            self.log("❌ Authentication: FAILED")
            
        if search_success:
            self.log("✅ User Search: PASSED")
        else:
            self.log("❌ User Search: FAILED")
            
        if chat_success:
            self.log("✅ Chat Functionality: PASSED")
        else:
            self.log("❌ Chat Functionality: FAILED")
            
        if call_success:
            self.log("✅ Call Functionality: PASSED")
        else:
            self.log("❌ Call Functionality: FAILED")
            
        if error_success:
            self.log("✅ Error Handling: PASSED")
        else:
            self.log("❌ Error Handling: FAILED")
        
        self.log("="*50)
        
        return self.tests_passed == self.tests_run

def main():
    tester = ConvoFlyAPITester()
    success = tester.run_all_tests()
    return 0 if success else 1

if __name__ == "__main__":
    sys.exit(main())