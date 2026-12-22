/**
 * Cloudflare Worker for Kali MorningStar Booking System
 * Deploy this as a Cloudflare Worker to handle database operations
 */

// Configuration - Set these in your Cloudflare Worker environment variables
// Required: API_KEY, DB (for D1), BOOKINGS_KV (for KV storage)

export default {
  async fetch(request, env, ctx) {
    // CORS headers
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-API-Key',
      'Access-Control-Max-Age': '86400',
    };

    // Handle preflight requests
    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    // Check API key for non-GET requests
    const apiKey = request.headers.get('X-API-Key');
    const validApiKey = env.API_KEY || 'YOUR_API_KEY_HERE';

    if (request.method !== 'GET' && apiKey !== validApiKey) {
      return new Response(
        JSON.stringify({ error: 'Invalid API key' }),
        { 
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      );
    }

    const url = new URL(request.url);
    const path = url.pathname;

    try {
      // Route handling
      switch (path) {
        case '/api/bookings':
          return await handleBookings(request, env);
        
        case '/api/bookings/health':
          return handleHealthCheck(request, env);
        
        case '/api/bookings/backup':
          return await handleBackup(request, env);
        
        case '/api/bookings/clear':
          return await handleClear(request, env);
        
        default:
          // Check if it's a booking ID route
          if (path.startsWith('/api/bookings/') && path.split('/').length === 4) {
            const id = path.split('/')[3];
            return await handleBookingById(request, env, id);
          }
          
          return new Response(
            JSON.stringify({ error: 'Not found' }),
            { 
              status: 404,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' }
            }
          );
      }
    } catch (error) {
      console.error('Worker error:', error);
      
      return new Response(
        JSON.stringify({ 
          error: 'Internal server error',
          message: error.message 
        }),
        { 
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      );
    }
  },
};

/**
 * Handle /api/bookings endpoint
 */
async function handleBookings(request, env) {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-API-Key',
  };

  switch (request.method) {
    case 'GET':
      return await getBookings(env);
    
    case 'POST':
      return await createBooking(request, env);
    
    default:
      return new Response(
        JSON.stringify({ error: 'Method not allowed' }),
        { 
          status: 405,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      );
  }
}

/**
 * Get all bookings
 */
async function getBookings(env) {
  try {
    let bookings = [];
    
    // Try D1 database first
    if (env.DB) {
      const { results } = await env.DB.prepare(
        "SELECT * FROM bookings ORDER BY createdAt DESC"
      ).all();
      
      bookings = results || [];
      
      // Store in KV as backup cache
      if (bookings.length > 0 && env.BOOKINGS_KV) {
        await env.BOOKINGS_KV.put('latest_bookings', JSON.stringify(bookings));
      }
      
    } 
    // Fallback to KV storage
    else if (env.BOOKINGS_KV) {
      const cached = await env.BOOKINGS_KV.get('latest_bookings');
      bookings = cached ? JSON.parse(cached) : [];
      
      // Also check for individual bookings in KV
      if (bookings.length === 0) {
        const keys = await env.BOOKINGS_KV.list();
        
        for (const key of keys.keys) {
          if (key.name.startsWith('booking_')) {
            const booking = await env.BOOKINGS_KV.get(key.name);
            if (booking) {
              bookings.push(JSON.parse(booking));
            }
          }
        }
        
        bookings.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      }
    }
    
    return new Response(
      JSON.stringify({ 
        success: true,
        count: bookings.length,
        bookings: bookings,
        timestamp: new Date().toISOString()
      }),
      { 
        headers: { 
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        }
      }
    );
    
  } catch (error) {
    console.error('Failed to get bookings:', error);
    
    return new Response(
      JSON.stringify({ 
        success: false,
        error: error.message,
        bookings: []
      }),
      { 
        status: 500,
        headers: { 
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        }
      }
    );
  }
}

/**
 * Create a new booking
 */
async function createBooking(request, env) {
  try {
    const bookingData = await request.json();
    
    // Validate required fields
    if (!bookingData.service || !bookingData.customerEmail) {
      return new Response(
        JSON.stringify({ 
          success: false,
          error: 'Missing required fields: service and customerEmail are required'
        }),
        { 
          status: 400,
          headers: { 
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          }
        }
      );
    }
    
    // Generate ID and timestamp
    const id = `booking_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const createdAt = new Date().toISOString();
    
    const fullBooking = {
      id,
      ...bookingData,
      createdAt,
      updatedAt: createdAt,
      status: bookingData.status || 'pending'
    };
    
    // Store in D1 if available
    if (env.DB) {
      try {
        await env.DB.prepare(
          `INSERT INTO bookings (
            id, service, customerName, customerEmail, phone, address,
            date, depositAmount, status, notes, createdAt, updatedAt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(
          fullBooking.id,
          fullBooking.service || '',
          fullBooking.customerName || '',
          fullBooking.customerEmail || '',
          fullBooking.phone || '',
          fullBooking.address || '',
          fullBooking.date || new Date().toISOString(),
          fullBooking.depositAmount || fullBooking.amount || '0',
          fullBooking.status || 'pending',
          fullBooking.notes || '',
          fullBooking.createdAt,
          fullBooking.updatedAt
        ).run();
        
      } catch (dbError) {
        console.error('D1 insert failed:', dbError);
        
        // Create table if it doesn't exist
        await env.DB.prepare(
          `CREATE TABLE IF NOT EXISTS bookings (
            id TEXT PRIMARY KEY,
            service TEXT,
            customerName TEXT,
            customerEmail TEXT,
            phone TEXT,
            address TEXT,
            date TEXT,
            depositAmount TEXT,
            status TEXT,
            notes TEXT,
            createdAt TEXT,
            updatedAt TEXT
          )`
        ).run();
        
        // Try insert again
        await env.DB.prepare(
          `INSERT INTO bookings (
            id, service, customerName, customerEmail, phone, address,
            date, depositAmount, status, notes, createdAt, updatedAt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(
          fullBooking.id,
          fullBooking.service || '',
          fullBooking.customerName || '',
          fullBooking.customerEmail || '',
          fullBooking.phone || '',
          fullBooking.address || '',
          fullBooking.date || new Date().toISOString(),
          fullBooking.depositAmount || fullBooking.amount || '0',
          fullBooking.status || 'pending',
          fullBooking.notes || '',
          fullBooking.createdAt,
          fullBooking.updatedAt
        ).run();
      }
    }
    
    // Always store in KV as backup
    if (env.BOOKINGS_KV) {
      await env.BOOKINGS_KV.put(`booking_${id}`, JSON.stringify(fullBooking));
      
      // Update cached list
      const cached = await env.BOOKINGS_KV.get('latest_bookings');
      let bookings = cached ? JSON.parse(cached) : [];
      bookings.unshift(fullBooking);
      
      // Keep only last 100 bookings in cache
      if (bookings.length > 100) {
        bookings = bookings.slice(0, 100);
      }
      
      await env.BOOKINGS_KV.put('latest_bookings', JSON.stringify(bookings));
    }
    
    return new Response(
      JSON.stringify({ 
        success: true,
        message: 'Booking created successfully',
        booking: fullBooking,
        id: fullBooking.id
      }),
      { 
        headers: { 
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        }
      }
    );
    
  } catch (error) {
    console.error('Failed to create booking:', error);
    
    return new Response(
      JSON.stringify({ 
        success: false,
        error: error.message
      }),
      { 
        status: 500,
        headers: { 
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        }
      }
    );
  }
}

/**
 * Handle individual booking by ID
 */
async function handleBookingById(request, env, id) {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-API-Key',
  };

  switch (request.method) {
    case 'GET':
      return await getBookingById(env, id);
    
    case 'PUT':
      return await updateBooking(request, env, id);
    
    case 'DELETE':
      return await deleteBooking(env, id);
    
    default:
      return new Response(
        JSON.stringify({ error: 'Method not allowed' }),
        { 
          status: 405,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        }
      );
  }
}

/**
 * Get booking by ID
 */
async function getBookingById(env, id) {
  try {
    let booking = null;
    
    // Try D1 first
    if (env.DB) {
      const result = await env.DB.prepare(
        "SELECT * FROM bookings WHERE id = ?"
      ).bind(id).first();
      
      booking = result;
    }
    
    // Fallback to KV
    if (!booking && env.BOOKINGS_KV) {
      const kvBooking = await env.BOOKINGS_KV.get(`booking_${id}`);
      booking = kvBooking ? JSON.parse(kvBooking) : null;
    }
    
    if (!booking) {
      return new Response(
        JSON.stringify({ 
          success: false,
          error: 'Booking not found'
        }),
        { 
          status: 404,
          headers: { 
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          }
        }
      );
    }
    
    return new Response(
      JSON.stringify({ 
        success: true,
        booking: booking
      }),
      { 
        headers: { 
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        }
      }
    );
    
  } catch (error) {
    console.error('Failed to get booking:', error);
    
    return new Response(
      JSON.stringify({ 
        success: false,
        error: error.message
      }),
      { 
        status: 500,
        headers: { 
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        }
      }
    );
  }
}

/**
 * Update booking
 */
async function updateBooking(request, env, id) {
  try {
    const updates = await request.json();
    
    // Get existing booking
    let existingBooking = null;
    
    if (env.DB) {
      existingBooking = await env.DB.prepare(
        "SELECT * FROM bookings WHERE id = ?"
      ).bind(id).first();
    }
    
    if (!existingBooking && env.BOOKINGS_KV) {
      const kvBooking = await env.BOOKINGS_KV.get(`booking_${id}`);
      existingBooking = kvBooking ? JSON.parse(kvBooking) : null;
    }
    
    if (!existingBooking) {
      return new Response(
        JSON.stringify({ 
          success: false,
          error: 'Booking not found'
        }),
        { 
          status: 404,
          headers: { 
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          }
        }
      );
    }
    
    // Merge updates
    const updatedBooking = {
      ...existingBooking,
      ...updates,
      updatedAt: new Date().toISOString()
    };
    
    // Update in D1
    if (env.DB) {
      await env.DB.prepare(
        `UPDATE bookings SET
          service = ?, customerName = ?, customerEmail = ?, phone = ?,
          address = ?, date = ?, depositAmount = ?, status = ?, notes = ?,
          updatedAt = ?
         WHERE id = ?`
      ).bind(
        updatedBooking.service || '',
        updatedBooking.customerName || '',
        updatedBooking.customerEmail || '',
        updatedBooking.phone || '',
        updatedBooking.address || '',
        updatedBooking.date || '',
        updatedBooking.depositAmount || '',
        updatedBooking.status || '',
        updatedBooking.notes || '',
        updatedBooking.updatedAt,
        id
      ).run();
    }
    
    // Update in KV
    if (env.BOOKINGS_KV) {
      await env.BOOKINGS_KV.put(`booking_${id}`, JSON.stringify(updatedBooking));
      
      // Update cached list
      const cached = await env.BOOKINGS_KV.get('latest_bookings');
      if (cached) {
        let bookings = JSON.parse(cached);
        const index = bookings.findIndex(b => b.id === id);
        
        if (index !== -1) {
          bookings[index] = updatedBooking;
          await env.BOOKINGS_KV.put('latest_bookings', JSON.stringify(bookings));
        }
      }
    }
    
    return new Response(
      JSON.stringify({ 
        success: true,
        message: 'Booking updated successfully',
        booking: updatedBooking
      }),
      { 
        headers: { 
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        }
      }
    );
    
  } catch (error) {
    console.error('Failed to update booking:', error);
    
    return new Response(
      JSON.stringify({ 
        success: false,
        error: error.message
      }),
      { 
        status: 500,
        headers: { 
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        }
      }
    );
  }
}

/**
 * Delete booking
 */
async function deleteBooking(env, id) {
  try {
    // Delete from D1
    if (env.DB) {
      await env.DB.prepare(
        "DELETE FROM bookings WHERE id = ?"
      ).bind(id).run();
    }
    
    // Delete from KV
    if (env.BOOKINGS_KV) {
      await env.BOOKINGS_KV.delete(`booking_${id}`);
      
      // Update cached list
      const cached = await env.BOOKINGS_KV.get('latest_bookings');
      if (cached) {
        let bookings = JSON.parse(cached);
        bookings = bookings.filter(b => b.id !== id);
        await env.BOOKINGS_KV.put('latest_bookings', JSON.stringify(bookings));
      }
    }
    
    return new Response(
      JSON.stringify({ 
        success: true,
        message: 'Booking deleted successfully'
      }),
      { 
        headers: { 
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        }
      }
    );
    
  } catch (error) {
    console.error('Failed to delete booking:', error);
    
    return new Response(
      JSON.stringify({ 
        success: false,
        error: error.message
      }),
      { 
        status: 500,
        headers: { 
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        }
      }
    );
  }
}

/**
 * Health check endpoint
 */
function handleHealthCheck(request, env) {
  return new Response(
    JSON.stringify({ 
      status: 'healthy',
      timestamp: new Date().toISOString(),
      environment: env.DB ? 'D1 + KV' : env.BOOKINGS_KV ? 'KV only' : 'No database configured'
    }),
    { 
      headers: { 
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      }
    }
  );
}

/**
 * Handle backup request
 */
async function handleBackup(request, env) {
  try {
    // Get all bookings for backup
    let allBookings = [];
    
    if (env.DB) {
      const { results } = await env.DB.prepare(
        "SELECT * FROM bookings ORDER BY createdAt DESC"
      ).all();
      
      allBookings = results || [];
      
    } else if (env.BOOKINGS_KV) {
      // Get from KV cache or scan all keys
      const cached = await env.BOOKINGS_KV.get('latest_bookings');
      
      if (cached) {
        allBookings = JSON.parse(cached);
      } else {
        const keys = await env.BOOKINGS_KV.list();
        
        for (const key of keys.keys) {
          if (key.name.startsWith('booking_')) {
            const booking = await env.BOOKINGS_KV.get(key.name);
            if (booking) {
              allBookings.push(JSON.parse(booking));
            }
          }
        }
      }
    }
    
    // Create backup in KV
    if (env.BOOKINGS_KV) {
      const backupId = `backup_${Date.now()}`;
      const backupData = {
        id: backupId,
        timestamp: new Date().toISOString(),
        count: allBookings.length,
        bookings: allBookings
      };
      
      await env.BOOKINGS_KV.put(backupId, JSON.stringify(backupData));
      
      // Keep only last 10 backups
      const allKeys = await env.BOOKINGS_KV.list();
      const backupKeys = allKeys.keys.filter(k => k.name.startsWith('backup_'));
      
      if (backupKeys.length > 10) {
        backupKeys.sort((a, b) => a.name.localeCompare(b.name));
        
        for (let i = 0; i < backupKeys.length - 10; i++) {
          await env.BOOKINGS_KV.delete(backupKeys[i].name);
        }
      }
      
      return new Response(
        JSON.stringify({ 
          success: true,
          message: `Backup created with ${allBookings.length} bookings`,
          backupId: backupId,
          count: allBookings.length
        }),
        { 
          headers: { 
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          }
        }
      );
      
    } else {
      return new Response(
        JSON.stringify({ 
          success: false,
          error: 'KV storage not configured for backups'
        }),
        { 
          status: 500,
          headers: { 
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*'
          }
        }
      );
    }
    
  } catch (error) {
    console.error('Backup failed:', error);
    
    return new Response(
      JSON.stringify({ 
        success: false,
        error: error.message
      }),
      { 
        status: 500,
        headers: { 
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        }
      }
    );
  }
}

/**
 * Handle clear all data
 */
async function handleClear(request, env) {
  try {
    let deletedCount = 0;
    
    // Clear D1 database
    if (env.DB) {
      const result = await env.DB.prepare("DELETE FROM bookings").run();
      deletedCount += result.meta.changes || 0;
      
      // Reset auto-increment if using SQLite sequence
      await env.DB.prepare("DELETE FROM sqlite_sequence WHERE name='bookings'").run();
    }
    
    // Clear KV storage
    if (env.BOOKINGS_KV) {
      const allKeys = await env.BOOKINGS_KV.list();
      
      for (const key of allKeys.keys) {
        if (key.name.startsWith('booking_') || key.name === 'latest_bookings') {
          await env.BOOKINGS_KV.delete(key.name);
          deletedCount++;
        }
      }
      
      // Keep backups
      const backupKeys = allKeys.keys.filter(k => k.name.startsWith('backup_'));
      
      for (const key of backupKeys) {
        await env.BOOKINGS_KV.delete(key.name);
      }
      
      deletedCount += backupKeys.length;
    }
    
    return new Response(
      JSON.stringify({ 
        success: true,
        message: `Cleared ${deletedCount} booking records`,
        deletedCount: deletedCount
      }),
      { 
        headers: { 
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        }
      }
    );
    
  } catch (error) {
    console.error('Clear failed:', error);
    
    return new Response(
      JSON.stringify({ 
        success: false,
        error: error.message
      }),
      { 
        status: 500,
        headers: { 
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*'
        }
      }
    );
  }
}
